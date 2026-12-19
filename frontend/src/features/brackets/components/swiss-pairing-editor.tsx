import { useState } from "react";
import {
  isPairingAuthorizationRequired,
  type Participant,
  type Round,
} from "@/features/brackets/api/competition";

type Act = (body: Record<string, unknown>) => Promise<unknown>;
type Pair = [string, string];

const pairKey = (a: string, b: string) => JSON.stringify([a, b].sort());
const methods: Record<string, string> = {
  blossom_optimal: "Blossom · ótimo global da rodada",
  horizon_optimal: "Ótimo global com restrições futuras",
  viable_incumbent: "Solução viável · ótimo não comprovado",
  manual: "Revisão manual validada",
  manual_exception: "Revisão manual com exceção autorizada",
  blossom_exception: "Blossom · exceção autorizada",
};

export function PairingAudit({ round }: { round: Round }) {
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
      <summary>Auditoria do pareamento</summary>
      <div className="bc-swiss-audit-grid">
        <div><small>Algoritmo</small><strong>{methods[audit.method] ?? audit.method}</strong></div>
        <div><small>Viabilidade futura</small><strong>{audit.strict_future ? "Certificada sem revanches" : "Exceção autorizada"}</strong></div>
        <div><small>Revanches nesta rodada</small><strong>{audit.rematches}</strong></div>
        <div><small>Seed</small><code>{audit.seed}</code></div>
      </div>
      <button type="button" onClick={download}>Baixar auditoria JSON</button>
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
  const active = participants.filter(p => p.active).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const [pairs, setPairs] = useState<Pair[]>(() => round.matches.map(m => [m.a, m.b]));
  const [bye, setBye] = useState(round.bye ?? "");
  const [blocked, setBlocked] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const ids = [...pairs.flat(), ...(bye ? [bye] : [])];
  const complete = ids.length === active.length && new Set(ids).size === ids.length && active.every(p => ids.includes(p.id)) && Boolean(bye) === Boolean(active.length % 2);
  const previous = new Set(prior.flatMap(r => r.matches.map(m => pairKey(m.a, m.b))));
  const repeated = pairs.filter(([a, b]) => previous.has(pairKey(a, b))).length;
  function resetFeedback() { setBlocked(false); setAuthorized(false); setError(""); setSaved(false); }
  function setFighter(index: number, side: 0 | 1, id: string) {
    setPairs(old => old.map((pair, i) => i === index ? (side === 0 ? [id, pair[1]] : [pair[0], id]) : pair));
    resetFeedback();
    onDirtyChange(true);
  }
  async function save(allowRematches = false) {
    if (busy || !complete || (allowRematches && !authorized)) return;
    setError(""); setSaved(false);
    try {
      await act({ action: "edit_pairing", phase: "rounds", round_number: round.number, pairs, bye: bye || null, allow_rematches: allowRematches });
      setBlocked(false); setAuthorized(false); setSaved(true); onDirtyChange(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível validar o pareamento.");
      setBlocked(isPairingAuthorizationRequired(caught));
      setAuthorized(false);
    }
  }
  function selectedSchool(id: string) {
    return active.find(p => p.id === id)?.club?.trim() || "Sem escola informada";
  }

  function options() {
    return <>{active.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</>;
  }
  return (
    <details className="bc-swiss-edit">
      <summary>Revisar e alterar confrontos</summary>
      {/* <p className="bc-muted">Selecione os atletas de cada combate. Cada atleta ativo deve aparecer uma única vez. As alterações serão verificadas no backend, inclusive a viabilidade de sete lutas.</p> */}
      <div className="bc-swiss-pairs">
        {pairs.map(([a, b], i) => (
          <div className="bc-swiss-pair" key={i}>
            <small>Combate {i + 1}</small>
            <label>Atleta A<select aria-label="Atleta A" disabled={busy} value={a} onChange={e => setFighter(i, 0, e.target.value)}>{options()}</select><small className="bc-athlete-school">{selectedSchool(a)}</small></label>
            <span aria-hidden="true">×</span>
            <label>Atleta B<select aria-label="Atleta B" disabled={busy} value={b} onChange={e => setFighter(i, 1, e.target.value)}>{options()}</select><small className="bc-athlete-school">{selectedSchool(b)}</small></label>
            {previous.has(pairKey(a, b)) && <span className="bc-swiss-rematch">Revanche</span>}
          </div>
        ))}
      </div>
      {Boolean(active.length % 2) && <label>Atleta com BYE<select aria-label="Atleta com BYE" disabled={busy} value={bye} onChange={e => { setBye(e.target.value); resetFeedback(); onDirtyChange(true); }}>{options()}</select><small className="bc-athlete-school">{selectedSchool(bye)}</small></label>}
      {!complete && <p role="alert" className="bc-error">Há atletas repetidos ou ausentes no rascunho. Corrija antes de salvar.</p>}
      {repeated > 0 && <p className="bc-muted">{repeated} confronto(s) repetido(s). Será necessária autorização explícita.</p>}
      {error && <p role="alert" className="bc-error">{error}</p>}
      {saved && <p role="status">Rascunho validado e salvo.</p>}
      <div className="bc-actions">
        <button type="button" disabled={busy} onClick={() => { setPairs(round.matches.map(m => [m.a,m.b])); setBye(round.bye ?? ""); resetFeedback(); onDirtyChange(false); }}>Restaurar rascunho</button>
        <button type="button" className="bc-primary" disabled={busy || !complete} onClick={() => void save()}>Validar e salvar</button>
      </div>
      {blocked && <div className="bc-swiss-warning">
        <strong>Exceção de pareamento</strong>
        <label className="bc-check"><input type="checkbox" checked={authorized} disabled={busy} onChange={e => setAuthorized(e.target.checked)}/> Autorizo a exceção de revanches ou de viabilidade futura apenas nesta rodada.</label>
        <button type="button" className="bc-swiss-exception" disabled={busy || !complete || !authorized} onClick={() => void save(true)}>Salvar exceção autorizada</button>
      </div>}
    </details>
  );
}
