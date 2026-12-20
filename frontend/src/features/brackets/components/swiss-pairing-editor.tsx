import { useContext, useState } from "react";
import { LanguageContext } from "@/hooks/use-language";
import { competitionErrorMessage } from "@/features/brackets/utils/competition-errors";
import {
  isPairingAuthorizationRequired,
  type Participant,
  type Round,
} from "@/features/brackets/api/competition";

type Act = (body: Record<string, unknown>) => Promise<unknown>;
type Pair = [string, string];

const pairKey = (a: string, b: string) => JSON.stringify([a, b].sort());
const methods: Record<string, [string, string]> = {
  blossom_optimal: ["Blossom · ótimo global da rodada", "Blossom · globally optimal round"],
  horizon_optimal: ["Ótimo global com restrições futuras", "Globally optimal with future constraints"],
  viable_incumbent: ["Solução viável · ótimo não comprovado", "Feasible solution · optimality not proven"],
  manual: ["Revisão manual validada", "Validated manual review"],
  manual_exception: ["Revisão manual com exceção autorizada", "Manual review with authorized exception"],
  blossom_exception: ["Blossom · exceção autorizada", "Blossom · authorized exception"],
};

export function PairingAudit({ round }: { round: Round }) {
  const en = useContext(LanguageContext)?.language === "en";
  const audit = round.pairing;
  if (!audit) return null;
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(audit, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `pareamento-rodada-${round.number}-${audit.seed}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <details className="bc-swiss-audit">
      <summary>{en ? "Pairing audit" : "Auditoria do pareamento"}</summary>
      <div className="bc-swiss-audit-grid">
        <div><small>{en ? "Algorithm" : "Algoritmo"}</small><strong>{methods[audit.method]?.[en ? 1 : 0] ?? audit.method}</strong></div>
        <div><small>{en ? "Future feasibility" : "Viabilidade futura"}</small><strong>{audit.strict_future ? (en ? "Certified without rematches" : "Certificada sem revanches") : (en ? "Exception authorized" : "Exceção autorizada")}</strong></div>
        <div><small>{en ? "Rematches this round" : "Revanches nesta rodada"}</small><strong>{audit.rematches}</strong></div>
        <div><small>Seed</small><code>{audit.seed}</code></div>
      </div>
      <button type="button" onClick={download}>{en ? "Download JSON audit" : "Baixar auditoria JSON"}</button>
      {/* <small className="bc-muted">O calendário de viabilidade é hipotético; apenas os confrontos publicados são oficiais.</small> */}
    </details>
  );
}

export function SwissPairingEditor({ round, participants, prior, busy, act, onDirtyChange }: {
  round: Round;
  participants: Participant[];
  prior: Round[];
  busy: boolean;
  act: Act;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const en = useContext(LanguageContext)?.language === "en";
  const active = participants.filter(p => p.active).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const [pairs, setPairs] = useState<Pair[]>(() => round.matches.map(m => [m.a, m.b]));
  const [bye, setBye] = useState(round.bye ?? "");
  const [blocked, setBlocked] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const ids = [...pairs.flat(), ...(bye ? [bye] : [])];
  const complete = ids.length === active.length && new Set(ids).size === ids.length && active.every(p => ids.includes(p.id)) && Boolean(bye) === Boolean(active.length % 2);
  const previous = new Set(prior.flatMap(r => r.matches.map(m => pairKey(m.a, m.b))));
  const repeated = pairs.filter(([a, b]) => previous.has(pairKey(a, b))).length;
  function resetFeedback() { setBlocked(false); setAuthorized(false); setError(null); setSaved(false); }
  function setFighter(index: number, side: 0 | 1, id: string) {
    setPairs(old => old.map((pair, i) => i === index ? (side === 0 ? [id, pair[1]] : [pair[0], id]) : pair));
    resetFeedback();
    onDirtyChange(true);
  }
  async function save(allowRematches = false) {
    if (busy || !complete || (allowRematches && !authorized)) return;
    setError(null); setSaved(false);
    try {
      await act({ action: "edit_pairing", phase: "rounds", round_number: round.number, pairs, bye: bye || null, allow_rematches: allowRematches });
      setBlocked(false); setAuthorized(false); setSaved(true); onDirtyChange(false);
    } catch (caught) {
      setError(caught);
      setBlocked(isPairingAuthorizationRequired(caught));
      setAuthorized(false);
    }
  }
  function selectedSchool(id: string) {
    return active.find(p => p.id === id)?.club?.trim() || (en ? "School not specified" : "Sem escola informada");
  }

  function options() {
    return <>{active.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</>;
  }
  return (
    <details className="bc-swiss-edit">
      <summary>{en ? "Review and edit pairings" : "Revisar e alterar confrontos"}</summary>
      <div className="bc-swiss-pairs">
        {pairs.map(([a, b], i) => (
          <div className="bc-swiss-pair" key={i}>
            <small>{en ? "Match" : "Combate"} {i + 1}</small>
            <label>{en ? "Athlete A" : "Atleta A"}<select aria-label={en ? "Athlete A" : "Atleta A"} disabled={busy} value={a} onChange={e => setFighter(i, 0, e.target.value)}>{options()}</select><small className="bc-athlete-school">{selectedSchool(a)}</small></label>
            <span aria-hidden="true">×</span>
            <label>{en ? "Athlete B" : "Atleta B"}<select aria-label={en ? "Athlete B" : "Atleta B"} disabled={busy} value={b} onChange={e => setFighter(i, 1, e.target.value)}>{options()}</select><small className="bc-athlete-school">{selectedSchool(b)}</small></label>
            {previous.has(pairKey(a, b)) && <span className="bc-swiss-rematch">{en ? "Rematch" : "Revanche"}</span>}
          </div>
        ))}
      </div>
      {Boolean(active.length % 2) && <label>{en ? "Athlete with bye" : "Atleta com BYE"}<select aria-label={en ? "Athlete with bye" : "Atleta com BYE"} disabled={busy} value={bye} onChange={e => { setBye(e.target.value); resetFeedback(); onDirtyChange(true); }}>{options()}</select><small className="bc-athlete-school">{selectedSchool(bye)}</small></label>}
      {!complete && <p role="alert" className="bc-error">{en ? "Athletes are duplicated or missing from the draft. Correct it before saving." : "Há atletas repetidos ou ausentes no rascunho. Corrija antes de salvar."}</p>}
      {repeated > 0 && <p className="bc-muted">{en ? `${repeated} repeated match(es). Explicit authorization is required.` : `${repeated} confronto(s) repetido(s). Será necessária autorização explícita.`}</p>}
      {Boolean(error) && <p role="alert" className="bc-error">{competitionErrorMessage(error, en)}</p>}
      {saved && <p role="status">{en ? "Draft validated and saved." : "Rascunho validado e salvo."}</p>}
      <div className="bc-actions">
        <button type="button" disabled={busy} onClick={() => { setPairs(round.matches.map(m => [m.a,m.b])); setBye(round.bye ?? ""); resetFeedback(); onDirtyChange(false); }}>{en ? "Restore draft" : "Restaurar rascunho"}</button>
        <button type="button" className="bc-primary" disabled={busy || !complete} onClick={() => void save()}>{en ? "Validate and save" : "Validar e salvar"}</button>
      </div>
      {blocked && <div className="bc-swiss-warning">
        <strong>{en ? "Pairing exception" : "Exceção de pareamento"}</strong>
        <label className="bc-check"><input type="checkbox" checked={authorized} disabled={busy} onChange={e => setAuthorized(e.target.checked)}/> {en ? "I authorize a rematch or future feasibility exception for this round only." : "Autorizo a exceção de revanches ou de viabilidade futura apenas nesta rodada."}</label>
        <button type="button" className="bc-swiss-exception" disabled={busy || !complete || !authorized} onClick={() => void save(true)}>{en ? "Save authorized exception" : "Salvar exceção autorizada"}</button>
      </div>}
    </details>
  );
}
