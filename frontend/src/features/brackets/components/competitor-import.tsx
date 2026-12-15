import { useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { getRegistrations, getRegistrationSources, type Participant } from "@/features/brackets/api/competition";
import { parseCompetitorCsv, type CsvCompetitor } from "./competitor-csv";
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
  const [sourceId, setSourceId] = useState<number | undefined>();
  const [passIds, setPassIds] = useState<number[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [name, setName] = useState("");
  const [club, setClub] = useState("");
  const [csvRows, setCsvRows] = useState<CsvCompetitor[]>([]);
  const [csvError, setCsvError] = useState("");
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const csvInput = useRef<HTMLInputElement>(null);
  const disabled = busy || submitting;
  const sources = useQuery({
    queryKey: ["competition-registration-sources", id, admin],
    queryFn: ({ signal }) => getRegistrationSources(id, admin, signal),
    enabled: mode === "db",
    retry: false,
  });
  const registrations = useQuery({
    queryKey: ["competition-registrations", id, admin, sourceId ?? "local"],
    queryFn: ({ signal }) => getRegistrations(id, admin, signal, sourceId),
    enabled: mode === "db",
  });

  const all = registrations.data ?? [];
  const linked = new Set(participants.map(person => person.registration_id));
  const isLinked = (regId: number) => linked.has(sourceId === undefined ? regId : `krb-prod:${regId}`);
  const passes = Array.from(new Map(all.map(reg => [reg.pass_id, reg.pass_name])).entries())
    .sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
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
    void submit({ action: "add", name: name.trim(), club: club.trim(), experience: 0 }, () => {
      setName("");
      setClub("");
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

      <p className="bc-muted">
        Os competidores são adicionados à modalidade atual. Cadastros avulsos não criam inscrições nem confirmam pagamentos.
      </p>

      {mode === "db" && (
        <div className="bc-import-body">
          {sources.isError && <p className="bc-error" role="alert">{sources.error instanceof Error ? sources.error.message : "Não foi possível carregar o krb-prod."}</p>}
          {(sources.data?.enabled || sourceId !== undefined) && (
            <label>Origem das inscrições
              <select value={sourceId ?? "local"} disabled={disabled} onChange={event => {
                setSourceId(event.target.value === "local" ? undefined : Number(event.target.value));
                setPassIds([]);
                setSelected([]);
                setNotice("");
              }}>
                <option value="local">Banco local — torneio atual</option>
                {(sources.data?.tournaments ?? []).map(t => <option key={t.id} value={t.id}>krb-prod — {t.name} (#{t.id})</option>)}
              </select>
            </label>
          )}
          <h4>Selecione os passes de competidor</h4>
          <p className="bc-muted">Selecione os inscritos pelos passes desejados, independentemente da confirmação de pagamento. Inscrições canceladas não são exibidas.</p>
          {registrations.isPending && <p role="status">Carregando inscrições...</p>}
          {registrations.isError && (
            <div className="bc-stack" role="alert">
              <p>{registrations.error instanceof Error ? registrations.error.message : "Não foi possível recuperar as inscrições."}</p>
              <button type="button" disabled={disabled} onClick={() => void registrations.refetch()}>
                Tentar novamente
              </button>
            </div>
          )}
          {registrations.isSuccess && !passes.length && <p className="bc-empty">Nenhuma inscrição disponível neste torneio.</p>}
          {passes.length > 0 && <div className="bc-import-passes">
            {passes.map(([passId, passName]) => (
              <label key={passId} className="bc-check bc-import-pass">
                <input type="checkbox" checked={passIds.includes(passId)} disabled={disabled}
                  onChange={event => togglePass(passId, event.target.checked)} />
                <span>{passName}</span>
                <small>{all.filter(reg => reg.pass_id === passId && !isLinked(reg.id)).length} disponíveis</small>
              </label>
            ))}
          </div>}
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
                      <small>{reg.club || "Sem escola informada"} · {reg.pass_name}</small>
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
              onClick={() => void submit({ action: "import", registration_ids: chosen, pass_ids: passIds, source_tournament_id: sourceId }, () => setSelected([]))}>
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
          <p className="bc-muted">Primeira coluna: nome. Segunda coluna: escola. Cabeçalho opcional. Separador vírgula ou ponto e vírgula, em UTF-8.</p>
          {reading && <p role="status">Lendo arquivo...</p>}
          {csvError && <p className="bc-error" role="alert">{csvError}</p>}
          {csvRows.length > 0 && (
            <>
              <h4>Prévia: {fileName} ({csvRows.length} competidores)</h4>
              <div className="bc-import-preview bc-table-wrap">
                <table>
                  <thead><tr><th scope="col">Nome</th><th scope="col">Escola</th></tr></thead>
                  <tbody>{csvRows.map((row, index) => (
                    <tr key={index}><td>{row.name}</td><td>{row.club}</td></tr>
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
