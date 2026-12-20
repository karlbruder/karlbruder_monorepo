import { useContext, useRef, useState, type FormEvent } from "react";
import { LanguageContext } from "@/hooks/use-language";
import { competitionErrorMessage } from "@/features/brackets/utils/competition-errors";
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

const registrationStatusLabels: Record<string, [string, string]> = {
  confirmed: ["Confirmada", "Confirmed"],
  awaiting_payment: ["Aguardando pagamento", "Awaiting payment"],
  awaiting_payment_confirmation: ["Aguardando confirmação de pagamento", "Awaiting payment confirmation"],
  waitlist: ["Lista de espera", "Waitlist"],
};

export function CompetitorImport({ id, admin, participants, busy, act }: Props) {
  const en = useContext(LanguageContext)?.language === "en";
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
      setNotice(en ? "Competitors added." : "Cadastro concluído.");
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
      setCsvError(en ? "Select a CSV file up to 256 KiB." : "Selecione um arquivo CSV de até 256 KiB.");
      return;
    }
    setReading(true);
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      setCsvRows(parseCompetitorCsv(text, en));
    } catch (error) {
      setCsvError(error instanceof TypeError
        ? (en ? "Save the CSV using UTF-8 encoding." : "Salve o CSV com codificação UTF-8.")
        : error instanceof CsvParseError ? error.message : (en ? "Could not read the CSV." : "Não foi possível ler o CSV."));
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
      <div className="bc-import-tabs" aria-label={en ? "Registration method" : "Forma de cadastro"}>
        {([
          ["db", en ? "Import registrations" : "Importar inscritos"],
          ["manual", en ? "Add manually" : "Adicionar manualmente"],
          ["csv", en ? "Import CSV" : "Importar CSV"],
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
          <h4>{en ? "Select competitor passes" : "Selecione os passes de competidor"}</h4>
          {registrations.isPending && <p role="status">{en ? "Loading registrations..." : "Carregando inscrições..."}</p>}
          {registrations.isError && (
            <div className="bc-stack" role="alert">
              <p>{competitionErrorMessage(registrations.error, en)}</p>
              <button type="button" disabled={disabled} onClick={() => void registrations.refetch()}>
                {en ? "Try again" : "Tentar novamente"}
              </button>
            </div>
          )}
          {registrations.isSuccess && !groups.length && <p className="bc-empty">{en ? "No confirmed registrations are available for this tournament." : "Nenhuma inscrição confirmada disponível neste torneio."}</p>}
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
                      <small className="bc-import-pass-count">{pass.count} {en ? "available" : "disponíveis"}</small>
                    </label>
                  ))}
              </div>
            </section>
          ))}
          {passIds.length > 0 && (
            <>
              <div className="bc-row">
                <h4>{en ? "Available registrations" : "Inscritos disponíveis"} ({available.length})</h4>
                <button type="button" disabled={disabled || !available.length}
                  onClick={() => setSelected(chosen.length === available.length ? [] : available.map(reg => reg.id))}>
                  {available.length > 0 && chosen.length === available.length ? (en ? "Deselect all" : "Desmarcar todos") : (en ? "Select all" : "Selecionar todos")}
                </button>
              </div>
              <div className="bc-import-preview bc-participant-scroll">
                {!available.length && <p className="bc-muted">{en ? "No registrations are available for these passes." : "Nenhum inscrito disponível nesses passes."}</p>}
                {available.map(reg => (
                  <label className="bc-check bc-import-person" key={reg.id}>
                    <input type="checkbox" checked={chosen.includes(reg.id)} disabled={disabled}
                      onChange={event => setSelected(old => event.target.checked
                        ? [...new Set([...old, reg.id])] : old.filter(value => value !== reg.id))} />
                    <span className="bc-import-person-info">
                      <strong>{reg.name}</strong>
                      <small>{reg.club || (en ? "School not specified" : "Sem escola informada")} · {reg.pass_name} · {reg.source_tournament_name}</small>
                    </span>
                    <span className={`bc-import-status ${reg.registration_status === "confirmed" ? "bc-import-status-confirmed" : ""}`}>
                      {registrationStatusLabels[reg.registration_status]?.[en ? 1 : 0] ?? (en ? "Unknown status" : "Situação desconhecida")}
                    </span>
                  </label>
                ))}
              </div>
            </>
          )}
          <div className="bc-import-actions">
            <button type="button" className="bc-primary" disabled={!ready || !chosen.length || registrations.isError || registrations.isFetching}
              onClick={() => void submit({ action: "import", registration_ids: chosen, pass_ids: passIds }, () => setSelected([]))}>
              {en ? "Import selected" : "Importar selecionados"} ({chosen.length})
            </button>
          </div>
        </div>
      )}

      {mode === "manual" && (
        <form className="bc-import-body" onSubmit={addManual}>
          <div className="bc-fields">
            <label>{en ? "Competitor name" : "Nome do competidor"}
              <input required maxLength={200} value={name} disabled={disabled} onChange={event => setName(event.target.value)} />
            </label>
            <label>{en ? "School or club" : "Escola ou clube"}
              <input required maxLength={200} value={club} disabled={disabled} onChange={event => setClub(event.target.value)} />
            </label>
            <label>{en ? "Years of experience (optional)" : "Anos de experiência (opcional)"}
              <input type="number" min={0} max={100} step={1} value={experience}
                placeholder={en ? "e.g. 3" : "Ex.: 3"} disabled={disabled}
                onChange={event => setExperience(event.target.value)} />
            </label>
          </div>
          <div className="bc-import-actions">
            <button type="submit" className="bc-primary" disabled={!ready || !name.trim() || !club.trim()}>
              {en ? "+ Add competitor" : "+ Adicionar competidor"}
            </button>
          </div>
        </form>
      )}

      {mode === "csv" && (
        <div className="bc-import-body">
          <label>{en ? "CSV file" : "Arquivo CSV"}
            <input ref={csvInput} type="file" accept=".csv,text/csv" disabled={disabled || reading}
              onChange={event => void readFile(event.target.files?.[0])} />
          </label>
          <p className="bc-muted">{en ? "Columns: name, school and years of practice (0 to 100, optional). Header optional. Use a comma or semicolon separator and UTF-8 encoding." : "Colunas: nome, escola e quantidade de anos de prática (0 a 100, opcional). Cabeçalho opcional. Separador vírgula ou ponto e vírgula, em UTF-8."}</p>
          {reading && <p role="status">{en ? "Reading file..." : "Lendo arquivo..."}</p>}
          {csvError && <p className="bc-error" role="alert">{csvError}</p>}
          {csvRows.length > 0 && (
            <>
              <h4>{en ? "Preview" : "Prévia"}: {fileName} ({csvRows.length} {en ? "competitors" : "competidores"})</h4>
              <div className="bc-import-preview bc-table-wrap">
                <table>
                  <thead><tr><th scope="col">{en ? "Name" : "Nome"}</th><th scope="col">{en ? "School" : "Escola"}</th><th scope="col">{en ? "Years of practice" : "Anos de prática"}</th></tr></thead>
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
              {en ? "Import CSV" : "Importar CSV"} ({csvRows.length})
            </button>
          </div>
        </div>
      )}

      {notice && <p className="bc-muted" role="status">{notice}</p>}
    </div>
  );
}
