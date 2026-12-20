import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { competitionErrorKey } from "@/features/brackets/utils/competition-errors";
import { useQuery } from "@tanstack/react-query";
import { getRegistrations, type Participant } from "@/features/brackets/api/competition";
import { CsvParseError, parseCompetitorCsv, type CsvCompetitor } from "@/features/brackets/components/competitor-csv";
import "@/features/brackets/styles/competitor-import.css";

type Props = {
  id: number;
  admin: string;
  participants: Participant[];
  busy: boolean;
  act: (body: Record<string, unknown>) => Promise<unknown>;
};

type Mode = "db" | "manual" | "csv";

export function CompetitorImport({ id, admin, participants, busy, act }: Props) {
  const { t } = useTranslation("competition");
  const { t: tCommon } = useTranslation("common");
  const { t: tErrors } = useTranslation("competitionErrors");
  const [mode, setMode] = useState<Mode>("db");
  const [passIds, setPassIds] = useState<number[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [name, setName] = useState("");
  const [club, setClub] = useState("");
  const [experience, setExperience] = useState("");
  const [csvRows, setCsvRows] = useState<CsvCompetitor[]>([]);
  const [csvError, setCsvError] = useState("");
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const csvInput = useRef<HTMLInputElement>(null);
  const disabled = busy || submitting;
  const registrations = useQuery({
    queryKey: ["competition-registrations", id, admin],
    queryFn: ({ signal }) => getRegistrations(id, admin, signal),
    enabled: mode === "db",
  });

  const all = registrations.data ?? [];
  const linked = new Set(participants.map(person => person.registration_id));
  const isLinked = (regId: number) => linked.has(regId);
  const events = new Map<number, {
    name: string;
    passes: Map<number, { name: string; count: number }>;
  }>();
  for (const reg of all) {
    let event = events.get(reg.source_tournament_id);
    if (!event) {
      event = { name: reg.source_tournament_name, passes: new Map() };
      events.set(reg.source_tournament_id, event);
    }
    let pass = event.passes.get(reg.pass_id);
    if (!pass) {
      pass = { name: reg.pass_name, count: 0 };
      event.passes.set(reg.pass_id, pass);
    }
    if (!isLinked(reg.id)) pass.count += 1;
  }
  const groups = Array.from(events.entries())
    .sort((a, b) => a[1].name.localeCompare(b[1].name, "pt-BR") || a[0] - b[0]);
  const available = all.filter(reg => passIds.includes(reg.pass_id) && !isLinked(reg.id));
  const chosen = available.filter(reg => selected.includes(reg.id)).map(reg => reg.id);
  const ready = !disabled;

  function registrationStatusLabel(status: string) {
    if (status === "confirmed") return tCommon("confirmedRegistration");
    if (status === "awaiting_payment") return tCommon("awaitingPayment");
    if (status === "awaiting_payment_confirmation") return t("awaitingPaymentConfirmation");
    if (status === "waitlist") return tCommon("waitlist");
    return t("unknownStatus");
  }

  function togglePass(passId: number, checked: boolean) {
    setPassIds(old => checked ? [...old, passId] : old.filter(value => value !== passId));
    // Do not retain invisible selections when switching passes.
    setSelected(old => old.filter(regId => !all.some(reg => reg.id === regId && reg.pass_id === passId)));
  }

  async function submit(body: Record<string, unknown>, onSuccess: () => void) {
    if (!ready || submitLock.current) return;
    submitLock.current = true;
    setNotice("");
    setSubmitting(true);
    try {
      await act(body);
      onSuccess();
      setNotice(t("competitorsAdded"));
    } catch {
      // The parent displays the server error; retain selection for correction.
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  async function readFile(file: File | undefined) {
    setCsvRows([]);
    setCsvError("");
    setFileName(file?.name ?? "");
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv") || file.size > 256 * 1024) {
      setCsvError(t("selectCsvUpTo256"));
      return;
    }
    setReading(true);
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      setCsvRows(parseCompetitorCsv(text));
    } catch (error) {
      setCsvError(error instanceof TypeError
        ? t("saveCsvUtf8")
        : error instanceof CsvParseError ? t(error.key, error.values ?? {}) : t("couldNotReadCsv"));
    } finally {
      setReading(false);
    }
  }

  function addManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !club.trim()) return;
    void submit({ action: "add", name: name.trim(), club: club.trim(), experience: experience === "" ? null : Number(experience) }, () => {
      setName("");
      setClub("");
      setExperience("");
    });
  }

  return (
    <div className="bc-roster-import">
      <div className="bc-import-tabs" aria-label={t("registrationMethod")}>
        {([
          ["db", t("importRegistrations")],
          ["manual", t("addManually")],
          ["csv", t("importCsv")],
        ] as const).map(([value, title]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            className={mode === value ? "bc-selected" : undefined}
            disabled={disabled || reading}
            onClick={() => { setMode(value); setNotice(""); }}
          >
            {title}
          </button>
        ))}
      </div>

      {mode === "db" && (
        <div className="bc-import-body">
          <h4>{t("selectCompetitorPasses")}</h4>
          {registrations.isPending && <p role="status">{t("loadingRegistrations")}</p>}
          {registrations.isError && (
            <div className="bc-stack" role="alert">
              <p>{tErrors(competitionErrorKey(registrations.error))}</p>
              <button type="button" disabled={disabled} onClick={() => void registrations.refetch()}>
                {t("tryAgain")}
              </button>
            </div>
          )}
          {registrations.isSuccess && !groups.length && <p className="bc-empty">{t("noConfirmedRegistrations")}</p>}
          {groups.map(([eventId, event]) => (
            <section className="bc-import-event" key={eventId} aria-label={event.name}>
              {groups.length > 1 && (
                <h5 className="bc-import-event-name">
                  {event.name}
                  {groups.some(([otherId, other]) => otherId !== eventId && other.name === event.name)
                    && <small> · #{eventId}</small>}
                </h5>
              )}
              <div className="bc-import-passes">
                {Array.from(event.passes.entries())
                  .sort((a, b) => a[1].name.localeCompare(b[1].name, "pt-BR"))
                  .map(([passId, pass]) => (
                    <label key={passId} className="bc-check bc-import-pass">
                      <input
                        type="checkbox"
                        checked={passIds.includes(passId)}
                        disabled={disabled}
                        onChange={event => togglePass(passId, event.target.checked)}
                      />
                      <span className="bc-import-pass-name">{pass.name}</span>
                      <small className="bc-import-pass-count">{pass.count} {t("available")}</small>
                    </label>
                  ))}
              </div>
            </section>
          ))}
          {passIds.length > 0 && (
            <>
              <div className="bc-row">
                <h4>{t("availableRegistrations")} ({available.length})</h4>
                <button type="button" disabled={disabled || !available.length}
                  onClick={() => setSelected(chosen.length === available.length ? [] : available.map(reg => reg.id))}>
                  {available.length > 0 && chosen.length === available.length ? t("deselectAll") : t("selectAll")}
                </button>
              </div>
              <div className="bc-import-preview bc-participant-scroll">
                {!available.length && <p className="bc-muted">{t("noRegistrationsForPasses")}</p>}
                {available.map(reg => (
                  <label className="bc-check bc-import-person" key={reg.id}>
                    <input type="checkbox" checked={chosen.includes(reg.id)} disabled={disabled}
                      onChange={event => setSelected(old => event.target.checked
                        ? [...new Set([...old, reg.id])] : old.filter(value => value !== reg.id))} />
                    <span className="bc-import-person-info">
                      <strong>{reg.name}</strong>
                      <small>{reg.club || t("schoolNotSpecified")} · {reg.pass_name} · {reg.source_tournament_name}</small>
                    </span>
                    <span className={`bc-import-status ${reg.registration_status === "confirmed" ? "bc-import-status-confirmed" : ""}`}>
                      {registrationStatusLabel(reg.registration_status)}
                    </span>
                  </label>
                ))}
              </div>
            </>
          )}
          <div className="bc-import-actions">
            <button type="button" className="bc-primary" disabled={!ready || !chosen.length || registrations.isError || registrations.isFetching}
              onClick={() => void submit({ action: "import", registration_ids: chosen, pass_ids: passIds }, () => setSelected([]))}>
              {t("importSelected")} ({chosen.length})
            </button>
          </div>
        </div>
      )}

      {mode === "manual" && (
        <form className="bc-import-body" onSubmit={addManual}>
          <div className="bc-fields">
            <label>{t("competitorName")}
              <input required maxLength={200} value={name} disabled={disabled} onChange={event => setName(event.target.value)} />
            </label>
            <label>{t("schoolOrClub")}
              <input required maxLength={200} value={club} disabled={disabled} onChange={event => setClub(event.target.value)} />
            </label>
            <label>{t("yearsOfExperienceOptional")}
              <input type="number" min={0} max={100} step={1} value={experience}
                placeholder={t("yearsExample")} disabled={disabled}
                onChange={event => setExperience(event.target.value)} />
            </label>
          </div>
          <div className="bc-import-actions">
            <button type="submit" className="bc-primary" disabled={!ready || !name.trim() || !club.trim()}>
              {t("addCompetitor")}
            </button>
          </div>
        </form>
      )}

      {mode === "csv" && (
        <div className="bc-import-body">
          <label>{t("csvFile")}
            <input ref={csvInput} type="file" accept=".csv,text/csv" disabled={disabled || reading}
              onChange={event => void readFile(event.target.files?.[0])} />
          </label>
          <p className="bc-muted">{t("csvColumnsHelp")}</p>
          {reading && <p role="status">{t("readingFile")}</p>}
          {csvError && <p className="bc-error" role="alert">{csvError}</p>}
          {csvRows.length > 0 && (
            <>
              <h4>{t("preview")}: {fileName} ({csvRows.length} {t("competitors")})</h4>
              <div className="bc-import-preview bc-table-wrap">
                <table>
                  <thead><tr><th scope="col">{t("name")}</th><th scope="col">{t("school")}</th><th scope="col">{t("yearsOfPractice")}</th></tr></thead>
                  <tbody>{csvRows.map((row, index) => (
                    <tr key={index}><td>{row.name}</td><td>{row.club}</td><td>{row.experience ?? "—"}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            </>
          )}
          <div className="bc-import-actions">
            <button type="button" className="bc-primary" disabled={!ready || reading || !csvRows.length}
              onClick={() => void submit({ action: "import_csv", competitors: csvRows }, () => {
                setCsvRows([]);
                setFileName("");
                if (csvInput.current) csvInput.current.value = "";
              })}>
              {t("importCsv")} ({csvRows.length})
            </button>
          </div>
        </div>
      )}

      {notice && <p className="bc-muted" role="status">{notice}</p>}
    </div>
  );
}
