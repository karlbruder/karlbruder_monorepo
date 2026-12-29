import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { bracketErrorKey } from "@/features/brackets/utils/bracket-errors";
import { isPairingAuthorizationRequired } from "@/features/brackets/staff/api/request";
import type { Participant, Round } from "@/features/brackets/api/schemas";
import type { BracketActions } from "@/features/brackets/staff/hooks/use-staff-bracket";

type Pair = [number, number];

const pairKey = (a: number, b: number) => JSON.stringify([a, b].sort((left, right) => left - right));
const methodKeys: Record<string, "blossomOptimal" | "horizonOptimal" | "viableIncumbent" | "manualReview" | "manualException" | "blossomException"> = {
  blossom_optimal: "blossomOptimal",
  horizon_optimal: "horizonOptimal",
  viable_incumbent: "viableIncumbent",
  manual: "manualReview",
  manual_exception: "manualException",
  blossom_exception: "blossomException",
};

export function PairingAudit({ round }: { round: Round }) {
  const { t } = useTranslation("bracket");
  const audit = round.pairing_audit;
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
      <summary>{t("pairingAudit")}</summary>
      <div className="bc-swiss-audit-grid">
        <div><small>{t("algorithm")}</small><strong>{methodKeys[audit.method] ? t(methodKeys[audit.method]) : audit.method}</strong></div>
        <div><small>{t("futureFeasibility")}</small><strong>{audit.strict_future ? t("certifiedWithoutRematches") : t("exceptionAuthorized")}</strong></div>
        <div><small>{t("rematchesThisRound")}</small><strong>{audit.rematches}</strong></div>
        <div><small>Seed</small><code>{audit.seed}</code></div>
      </div>
      <button type="button" onClick={download}>{t("downloadJsonAudit")}</button>
      {/* <small className="bc-muted">O calendário de viabilidade é hipotético; apenas os confrontos publicados são oficiais.</small> */}
    </details>
  );
}

export function SwissPairingEditor({ round, participants, prior, busy, editPairings, onDirtyChange }: {
  round: Round;
  participants: Participant[];
  prior: Round[];
  busy: boolean;
  editPairings: BracketActions["editPairings"];
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useTranslation("bracket");
  const { t: tErrors } = useTranslation("bracketErrors");
  const active = participants.filter(p => p.active).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const [pairs, setPairs] = useState<Pair[]>(() => round.matches.map(m => [m.a, m.b]));
  const [bye, setBye] = useState<number | "">(round.bye ?? "");
  const [blocked, setBlocked] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const draftRegion = useRef<HTMLDetailsElement>(null);
  const ids = [...pairs.flat(), ...(bye === "" ? [] : [bye])];
  const complete = ids.length === active.length && new Set(ids).size === ids.length && active.every(p => ids.includes(p.id)) && (bye !== "") === Boolean(active.length % 2);
  const previous = new Set(prior.flatMap(r => r.matches.map(m => pairKey(m.a, m.b))));
  const repeated = pairs.filter(([a, b]) => previous.has(pairKey(a, b))).length;
  function resetFeedback() { setBlocked(false); setAuthorized(false); setError(null); setSaved(false); }
  function setFighter(index: number, side: 0 | 1, id: number) {
    setPairs(old => old.map((pair, i) => i === index ? (side === 0 ? [id, pair[1]] : [pair[0], id]) : pair));
    resetFeedback();
    onDirtyChange(true);
  }
  async function save(allowRematches = false) {
    if (busy || !complete || (allowRematches && !authorized)) return;
    setError(null); setSaved(false);
    try {
      await editPairings(round.id, { pairs, bye: bye === "" ? null : bye, allow_rematches: allowRematches });
      draftRegion.current?.dispatchEvent(new Event("form-saved", { bubbles: true }));
      setBlocked(false); setAuthorized(false); setSaved(true); onDirtyChange(false);
    } catch (caught) {
      setError(caught);
      setBlocked(isPairingAuthorizationRequired(caught));
      setAuthorized(false);
    }
  }
  function selectedClub(id: number | "") {
    return active.find(p => p.id === id)?.club?.trim() || t("clubNotSpecified");
  }

  function options() {
    return <>{active.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</>;
  }
  return (
    <details ref={draftRegion} data-unsaved-region className="bc-swiss-edit">
      <summary>{t("reviewAndEditPairings")}</summary>
      <div className="bc-swiss-pairs">
        {pairs.map(([a, b], i) => (
          <div className="bc-swiss-pair" key={i}>
            <small>{t("matchLabel")} {i + 1}</small>
            <label>{t("athleteA")}<select aria-label={t("athleteA")} disabled={busy} value={a} onChange={e => setFighter(i, 0, Number(e.target.value))}>{options()}</select><small className="bc-athlete-club">{selectedClub(a)}</small></label>
            <span aria-hidden="true">×</span>
            <label>{t("athleteB")}<select aria-label={t("athleteB")} disabled={busy} value={b} onChange={e => setFighter(i, 1, Number(e.target.value))}>{options()}</select><small className="bc-athlete-club">{selectedClub(b)}</small></label>
            {previous.has(pairKey(a, b)) && <span className="bc-swiss-rematch">{t("rematch")}</span>}
          </div>
        ))}
      </div>
      {Boolean(active.length % 2) && <label>{t("athleteWithBye")}<select aria-label={t("athleteWithBye")} disabled={busy} value={bye} onChange={e => { setBye(Number(e.target.value)); resetFeedback(); onDirtyChange(true); }}>{options()}</select><small className="bc-athlete-club">{selectedClub(bye)}</small></label>}
      {!complete && <p role="alert" className="bc-error">{t("pairingDraftInvalid")}</p>}
      {repeated > 0 && <p className="bc-muted">{t("repeatedMatchesNeedAuthorization", { count: repeated })}</p>}
      {Boolean(error) && <p role="alert" className="bc-error">{tErrors(bracketErrorKey(error))}</p>}
      {saved && <p role="status">{t("draftValidatedAndSaved")}</p>}
      <div className="bc-actions">
        <button type="button" disabled={busy} onClick={() => { setPairs(round.matches.map(m => [m.a,m.b])); setBye(round.bye ?? ""); resetFeedback(); onDirtyChange(false); draftRegion.current?.dispatchEvent(new Event("form-saved", { bubbles: true })); }}>{t("restoreDraft")}</button>
        <button type="button" className="bc-primary" disabled={busy || !complete} onClick={() => void save()}>{t("validateAndSave")}</button>
      </div>
      {blocked && <div className="bc-swiss-warning">
        <strong>{t("pairingException")}</strong>
        <label className="bc-check"><input type="checkbox" checked={authorized} disabled={busy} onChange={e => setAuthorized(e.target.checked)}/> {t("authorizePairingException")}</label>
        <button type="button" className="bc-swiss-exception" disabled={busy || !complete || !authorized} onClick={() => void save(true)}>{t("saveAuthorizedException")}</button>
      </div>}
    </details>
  );
}
