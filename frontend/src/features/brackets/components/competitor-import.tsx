import { useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { getRegistrations, type Participant } from "@/features/brackets/api/competition";
import { parseCompetitorCsv, type CsvCompetitor } from "@/features/brackets/components/competitor-csv";
import "../styles/competitor-import.css";

type Props = {
  id: number;
  admin: string;
  participants: Participant[];
  busy: boolean;
  act: (body: Record<string, unknown>) => Promise<unknown>;
};

type Mode = "db" | "manual" | "csv";

const registrationStatusLabels: Record<string, string> = {
  confirmed: "Confirmada",
  awaiting_payment: "Aguardando pagamento",
  awaiting_payment_confirmation: "Aguardando confirmação de pagamento",
  waitlist: "Lista de espera",
};

export function CompetitorImport({ id, admin, participants, busy, act }: Props) {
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
    queryKey: ["competition-registrations", id, admin, "krb-prod"],
    queryFn: ({ signal }) => getRegistrations(id, admin, signal),
    enabled: mode === "db",
  });

  const all = registrations.data ?? [];
  const linked = new Set(participants.map(person => person.registration_id));
  const isLinked = (regId: number) => linked.has(`krb-prod:${regId}`);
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
      setNotice("Cadastro concluído.");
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
      setCsvError("Selecione um arquivo CSV de até 256 KiB.");
      return;
    }
    setReading(true);
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      setCsvRows(parseCompetitorCsv(text));
    } catch (error) {
      setCsvError(error instanceof TypeError
        ? "Salve o CSV com codificação UTF-8."
        : error instanceof Error ? error.message : "Não foi possível ler o CSV.");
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
      <div className="bc-import-tabs" aria-label="Forma de cadastro">
        {([
          ["db", "Importar inscritos"],
          ["manual", "Adicionar manualmente"],
          ["csv", "Importar CSV"],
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
          <h4>Selecione os passes de competidor</h4>
          {/* <p className="bc-muted">Selecione os passes desejados. Inscrições canceladas não são exibidas.</p> */}
          {registrations.isPending && <p role="status">Carregando inscrições...</p>}
          {registrations.isError && (
            <div className="bc-stack" role="alert">
              <p>{registrations.error instanceof Error ? registrations.error.message : "Não foi possível recuperar as inscrições."}</p>
              <button type="button" disabled={disabled} onClick={() => void registrations.refetch()}>
                Tentar novamente
              </button>
            </div>
          )}
          {registrations.isSuccess && !groups.length && <p className="bc-empty">Nenhuma inscrição disponível no krb-prod.</p>}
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
                      <small className="bc-import-pass-count">{pass.count} disponíveis</small>
                    </label>
                  ))}
              </div>
            </section>
          ))}
          {passIds.length > 0 && (
            <>
              <div className="bc-row">
                <h4>Inscritos disponíveis ({available.length})</h4>
                <button type="button" disabled={disabled || !available.length}
                  onClick={() => setSelected(chosen.length === available.length ? [] : available.map(reg => reg.id))}>
                  {available.length > 0 && chosen.length === available.length ? "Desmarcar todos" : "Selecionar todos"}
                </button>
              </div>
              <div className="bc-import-preview bc-participant-scroll">
                {!available.length && <p className="bc-muted">Nenhum inscrito disponível nesses passes.</p>}
                {available.map(reg => (
                  <label className="bc-check bc-import-person" key={reg.id}>
                    <input type="checkbox" checked={chosen.includes(reg.id)} disabled={disabled}
                      onChange={event => setSelected(old => event.target.checked
                        ? [...new Set([...old, reg.id])] : old.filter(value => value !== reg.id))} />
                    <span className="bc-import-person-info">
                      <strong>{reg.name}</strong>
                      <small>{reg.club || "Sem escola informada"} · {reg.pass_name} · {reg.source_tournament_name}</small>
                    </span>
                    <span className={`bc-import-status ${reg.registration_status === "confirmed" ? "bc-import-status-confirmed" : ""}`}>
                      {registrationStatusLabels[reg.registration_status] ?? reg.registration_status}
                    </span>
                  </label>
                ))}
              </div>
            </>
          )}
          <div className="bc-import-actions">
            <button type="button" className="bc-primary" disabled={!ready || !chosen.length || registrations.isError || registrations.isFetching}
              onClick={() => void submit({ action: "import", registration_ids: chosen, pass_ids: passIds }, () => setSelected([]))}>
              Importar selecionados ({chosen.length})
            </button>
          </div>
        </div>
      )}

      {mode === "manual" && (
        <form className="bc-import-body" onSubmit={addManual}>
          <div className="bc-fields">
            <label>Nome do competidor
              <input required maxLength={200} value={name} disabled={disabled} onChange={event => setName(event.target.value)} />
            </label>
            <label>Escola ou clube
              <input required maxLength={200} value={club} disabled={disabled} onChange={event => setClub(event.target.value)} />
            </label>
            <label>Anos de experiência (opcional)
              <input type="number" min={0} max={100} step={1} value={experience}
                placeholder="Ex.: 3" disabled={disabled}
                onChange={event => setExperience(event.target.value)} />
            </label>
          </div>
          <div className="bc-import-actions">
            <button type="submit" className="bc-primary" disabled={!ready || !name.trim() || !club.trim()}>
              + Adicionar competidor
            </button>
          </div>
        </form>
      )}

      {mode === "csv" && (
        <div className="bc-import-body">
          <label>Arquivo CSV
            <input ref={csvInput} type="file" accept=".csv,text/csv" disabled={disabled || reading}
              onChange={event => void readFile(event.target.files?.[0])} />
          </label>
          <p className="bc-muted">Colunas: nome, escola e quantidade de anos de prática (0 a 100, opcional). Cabeçalho opcional. Separador vírgula ou ponto e vírgula, em UTF-8.</p>
          {reading && <p role="status">Lendo arquivo...</p>}
          {csvError && <p className="bc-error" role="alert">{csvError}</p>}
          {csvRows.length > 0 && (
            <>
              <h4>Prévia: {fileName} ({csvRows.length} competidores)</h4>
              <div className="bc-import-preview bc-table-wrap">
                <table>
                  <thead><tr><th scope="col">Nome</th><th scope="col">Escola</th><th scope="col">Anos de prática</th></tr></thead>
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
              Importar CSV ({csvRows.length})
            </button>
          </div>
        </div>
      )}

      {notice && <p className="bc-muted" role="status">{notice}</p>}
    </div>
  );
}
