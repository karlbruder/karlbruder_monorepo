import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { BracketActions } from "@/features/brackets/staff/hooks/use-staff-bracket";
import type { Participant } from "@/features/brackets/api/schemas";
import { useCompetitorCandidates } from "@/features/brackets/staff/hooks/use-competitor-candidates";
import { CompetitorImportCsv } from "@/features/brackets/staff/components/competitor-import-csv";
import { CompetitorImportManual } from "@/features/brackets/staff/components/competitor-import-manual";
import { CompetitorImportRegistrations } from "@/features/brackets/staff/components/competitor-import-registrations";
import { CsvParseError, parseCompetitorCsv, type CsvCompetitor } from "@/features/brackets/staff/utils/competitor-csv";
import "@/features/brackets/staff/components/competitor-import.css";

type Props = {
  id: number;
  discipline?: string;
  admin: string;
  participants: Participant[];
  busy: boolean;
  actions: Pick<BracketActions, "addCompetitor" | "addCompetitors" | "importRegistrations">;
};

type Mode = "db" | "manual" | "csv";

export function CompetitorImport({ id, discipline, admin, participants, busy, actions }: Props) {
  const { t } = useTranslation("bracket");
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
  const registrations = useCompetitorCandidates(id, admin, mode === "db", discipline);

  const all = registrations.data ?? [];
  const ready = !disabled;

  function togglePass(passId: number, checked: boolean) {
    setPassIds(old => checked ? [...old, passId] : old.filter(value => value !== passId));
    // Do not retain invisible selections when switching passes.
    setSelected(old => old.filter(regId => !all.some(reg => reg.id === regId && reg.pass_id === passId)));
  }

  async function submit(add: () => Promise<unknown>, onSuccess: () => void) {
    if (!ready || submitLock.current) return;
    submitLock.current = true;
    setNotice("");
    setSubmitting(true);
    try {
      await add();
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
    void submit(() => actions.addCompetitor({ name: name.trim(), club: club.trim(), experience: experience === "" ? null : Number(experience) }), () => {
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
        <CompetitorImportRegistrations
          participants={participants}
          registrations={all}
          pending={registrations.isPending}
          error={registrations.isError ? registrations.error : null}
          fetching={registrations.isFetching}
          disabled={disabled}
          ready={ready}
          passIds={passIds}
          selected={selected}
          onTogglePass={togglePass}
          onSelectedChange={setSelected}
          onRetry={() => void registrations.refetch()}
          onImport={registrationIds => void submit(() => actions.importRegistrations(registrationIds, passIds), () => setSelected([]))}
        />
      )}

      {mode === "manual" && (
        <CompetitorImportManual
          name={name}
          club={club}
          experience={experience}
          disabled={disabled}
          ready={ready}
          onNameChange={setName}
          onClubChange={setClub}
          onExperienceChange={setExperience}
          onSubmit={addManual}
        />
      )}

      {mode === "csv" && (
        <CompetitorImportCsv
          csvInput={csvInput}
          csvRows={csvRows}
          csvError={csvError}
          fileName={fileName}
          reading={reading}
          disabled={disabled}
          ready={ready}
          onFile={file => void readFile(file)}
          onImport={() => void submit(() => actions.addCompetitors(csvRows), () => {
            setCsvRows([]);
            setFileName("");
            if (csvInput.current) csvInput.current.value = "";
          })}
        />
      )}

      {notice && <p className="bc-muted" role="status">{notice}</p>}
    </div>
  );
}
