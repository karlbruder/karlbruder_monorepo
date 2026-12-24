import { useState } from "react";
import { useTranslation } from "react-i18next";
import { competitionErrorKey } from "@/features/brackets/utils/competition-errors";
import type { MatchExchange, Competition, Match, Penalty, Phase, Round } from "@/features/brackets/api/competition";
import { AthleteIdentity } from "@/features/brackets/components/athlete-identity";
import { MatchPenaltyList, type PenaltyChange } from "@/features/brackets/components/match-penalty-list";
import { matchResult } from "@/features/brackets/utils/match-result";
import { interruptingCompetitorIds, netMatchScore, yellowDeduction } from "@/features/brackets/utils/penalty-effects";
import { EditDialog } from "@/components/edit-dialog";
import { exchangeKinds, clubLabel, phaseLabel, type Act } from "@/features/brackets/utils/competition-view";

export function MatchDetail({
  m, round, phase, names, clubs, admin, act, busy, close, points, timeLimit = 180, penalties = [], mutatePenalty, penaltyBusy = false,
}: {
  m: Match;
  round: Round;
  phase: Phase;
  names: Record<string, string>;
  clubs: Record<string, string>;
  admin: boolean;
  act: Act;
  busy: boolean;
  close: () => void;
  points: Competition["state"]["points"];
  timeLimit?: number;
  penalties?: Penalty[];
  mutatePenalty?: (change: PenaltyChange) => Promise<unknown>;
  penaltyBusy?: boolean;
}) {
  const { t: tr } = useTranslation("competition");
  const { t: tErrors } = useTranslation("competitionErrors");
  const [exchanges, setExchanges] = useState<MatchExchange[]>(m.exchanges.map(({ side, kind, seconds }) => ({ side, kind, seconds })));
  const [video, setVideo] = useState(m.video);
  const [consent, setConsent] = useState(false);
  const [expired, setExpired] = useState(!!m.time_expired);
  const [outcome, setOutcome] = useState(m.outcome);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string; cause?: unknown } | null>(null);
  const base = { phase, round_number: round.number, match_id: m.id };
  const arena = round.arenas?.find(item => item.number === m.arena_number);
  const result = matchResult(m, penalties);
  const editable = admin && !m.confirmed && round.published && !round.closed;
  const limit = round.max_exchanges_per_match ?? 7;
  const control = round.control_points ?? 3;
  const pts = (exchange: MatchExchange) => (exchange.kind === "none" || exchange.kind === "inconclusive") ? 0 : exchange.kind === "control" ? control : points[exchange.kind];
  const update = (index: number, patch: Partial<MatchExchange>) => { setFeedback(null); setExchanges(old => old.map((item, i) => i === index ? { ...item, ...patch } : item)); };
  const score = (side: "a" | "b") => netMatchScore(exchanges, side, points, control, yellowDeduction(penalties, m.id, m[side]));
  const counted = exchanges.filter(exchange => exchange.kind !== "inconclusive").length;
  const interrupted = interruptingCompetitorIds(penalties, m);
  const canConfirm = outcome !== "normal" || interrupted.size === 1 || expired || counted === limit;
  const add = (side: MatchExchange["side"], kind: MatchExchange["kind"]) => { setFeedback(null); setExchanges(old => [...old, { side, kind, seconds: null }]); };
  const pending = busy || penaltyBusy;
  const save = async (confirmed: boolean) => {
    if (!editable || pending) return;
    setFeedback(null);
    if (confirmed && !canConfirm) { setFeedback({ error: true, text: tr("reachExchangeLimitOrSelectTimeExpired") }); return; }
    if (confirmed && !window.confirm(tr("confirmResultWarning"))) return;
    try {
      await act({
        ...base,
        action: "save_match",
        exchanges: exchanges.map(({ side, kind, seconds }) => ({ side, kind, seconds })),
        time_expired: expired,
        outcome,
        confirmed,
        video: m.video,
        publication_authorized: false,
      });
      setFeedback({ error: false, text: confirmed ? tr("resultConfirmedNotice") : tr("provisionalScoreSaved") });
    } catch (err) { setFeedback({ error: true, text: "", cause: err }); }
  };
  const dirty = JSON.stringify({ exchanges, expired, outcome }) !== JSON.stringify({ exchanges: m.exchanges.map(({ side, kind, seconds }) => ({ side, kind, seconds })), expired: !!m.time_expired, outcome: m.outcome });
  const requestClose = () => { if (pending) return; if ((editable && dirty || admin && video !== m.video) && !window.confirm(tr("thereAreUnsavedChangesCloseAnyway"))) return; close(); };
  const saveVideo = async () => { setFeedback(null); try { await act({ ...base, action: "video", video, publication_authorized: consent }); setFeedback({ error: false, text: tr("videoLinkSaved") }); } catch (err) { setFeedback({ error: true, text: "", cause: err }); } };
  const reopen = async () => {
    if (!admin || !m.confirmed || pending) return;
    if (!window.confirm(tr("confirmReopenMatch"))) return;
    setFeedback(null);
    try {
      await act({ ...base, action: "reopen_match" });
      setFeedback({ error: false, text: tr("matchReopened") });
    } catch (err) { setFeedback({ error: true, text: "", cause: err }); }
  };
  const runPenalty = async (change: PenaltyChange) => {
    if (!mutatePenalty || pending) return;
    setFeedback(null);
    try {
      await mutatePenalty(change);
      setFeedback({ error: false, text: tr("penaltySaved") });
    } catch (err) {
      setFeedback({ error: true, text: "", cause: err });
      throw err;
    }
  };
  return (
    <EditDialog title={tr("matchDetails")} closeLabel={tr("closeMatchDetails")} busy={pending} onClose={requestClose}>
    <section className="bc-detail bc-stack" aria-label={tr("matchInformation")}>
      {result && (
        <div className={`bc-match-result bc-match-result-${result.kind}`} role="status">
          <span className="bc-match-result-icon" aria-hidden="true">
            {result.kind === "win" ? "♛" : result.kind === "draw" ? "=" : "–"}
          </span>
          <div>
            <span className="bc-match-result-label">
              {result.kind === "win" ? tr("matchWinner") : tr("finalResult")}
            </span>
            <strong>
              {result.kind === "win"
                ? names[m[result.side]] ?? tr("winningAthlete")
                : result.kind === "draw" ? tr("draw") : tr("noWinner")}
            </strong>
            {result.kind === "win" && (
              <small className="bc-athlete-club">{(clubLabel(clubs[m[result.side]]) || tr("clubNotSpecified"))}</small>
            )}
            <small>
              {result.kind === "win" && result.walkover
                ? (result.imposed ? tr("walkoverWinOpponentDisqualified") : tr("walkoverWinOpponentAbsent"))
                : result.kind === "win" && result.imposed
                  ? tr("imposedWinByCard")
                  : result.kind === "absent" ? tr("bothAthletesAbsent")
                  : `${tr("confirmedScore")}: ${m.score_a} × ${m.score_b}`}
            </small>
          </div>
        </div>
      )}
      <p className="bc-muted">
        {tr(phaseLabel(phase))} · {tr("round")} {round.number}
        {arena && ` · Arena ${arena.number}`}
        {admin && arena?.judge_name && ` · ${tr("judge")}: ${arena.judge_name}`}
      </p>
      <div className="bc-row"><span className="bc-chip">{m.confirmed ? tr("resultConfirmed") : editable ? tr("editingScore") : m.exchanges.length ? tr("provisionalScore") : tr("awaitingMatch")}</span>
      </div>
      <div className="bc-score bc-scoreboard" aria-live="polite">
        <div className="bc-score-side bc-side-a"><small>{tr("athleteARed")}</small><AthleteIdentity name={names[m.a]} club={clubs[m.a]} /><strong>{editable ? score("a") : m.score_a}</strong></div>
        <span className="bc-versus">×</span>
        <div className="bc-score-side bc-side-b"><small>{tr("athleteBGreen")}</small><AthleteIdentity name={names[m.b]} club={clubs[m.b]} /><strong>{editable ? score("b") : m.score_b}</strong></div>
      </div>
      {interrupted.size === 1 && (
        <p className="bc-locked" role="status">{tr("interruptingCardNotice", { athlete: names[[...interrupted][0]] })}</p>
      )}
      {m.confirmed && <p className="bc-locked" role="status">{tr("confirmedResultLockedNotice")}</p>}
      {admin && m.confirmed && (
        <button type="button" disabled={pending} onClick={() => void reopen()}>{tr("reopenMatch")}</button>
      )}
      {editable ? <fieldset className="bc-edit bc-editor" disabled={pending}>
        <div className="bc-row"><h3>{tr("exchangesHeading")}</h3><span className="bc-chip">{tr("exchangesCounted", { counted, limit })}</span></div>
        <div className="bc-quick-grid">
          {(["a", "b"] as const).map(side => <div className={`bc-quick-side bc-quick-${side}`} key={side}><AthleteIdentity name={names[m[side]]} club={clubs[m[side]]} /><div className="bc-quick-buttons">{(["limbs", "torso", "head", "control"] as const).map(kind => <button key={kind} type="button" className={`bc-add-${side}`} disabled={counted >= limit && phase !== "final_ties" && phase !== "tag_ties"} onClick={() => add(side, kind)}>{tr(exchangeKinds[kind])} <b>+{kind === "control" ? control : points[kind]}</b></button>)}</div></div>)}
        </div>
        <div className="bc-neutral-actions"><button type="button" disabled={counted >= limit && phase !== "final_ties" && phase !== "tag_ties"} onClick={() => add("none", "none")}>{tr("noScore")}</button><button type="button" disabled={counted >= limit && phase !== "final_ties" && phase !== "tag_ties"} onClick={() => add("none", "inconclusive")}>{tr("restartExchange")}</button></div>
        <h3>{tr("exchangeLog")}</h3>
        <div className="bc-exchange-log">{exchanges.map((exchange, i) => (<div className="bc-log-row" key={i}>
          <span className="bc-log-number">{i + 1}</span>
          <span className={`bc-log-side bc-log-${exchange.side}`}>{exchange.side === "none" ? tr("noOne") : names[m[exchange.side]]}</span>
          <span>{tr(exchangeKinds[exchange.kind])}</span><strong className={`bc-points-${exchange.side}`}>+{pts(exchange)}</strong>
          <label className="bc-time-field"><span>{tr("timeS")}</span><input aria-label={tr("exchangeTimeAria", { number: i + 1 })} type="number" min={0} max={phase === "final_ties" || phase === "tag_ties" ? undefined : timeLimit} step={1} placeholder="—" value={exchange.seconds ?? ""} onChange={e => update(i, { seconds: e.target.value === "" ? null : Number(e.target.value) })} /></label>
          <button type="button" className="bc-remove" aria-label={tr("removeExchangeAria", { number: i + 1 })} onClick={() => { setFeedback(null); setExchanges(old => old.filter((_, j) => j !== i)); }}>{tr("remove")}</button>
        </div>))}</div>
        <div className="bc-absences">
          <h3>{tr("absences")}</h3>
          <div className="bc-absence-actions">
            {([
              ["a_absent", `${tr("absenceOf")} ${names[m.a]}`],
              ["b_absent", `${tr("absenceOf")} ${names[m.b]}`],
              ["both_absent", tr("bothAbsent")],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={outcome === value}
                onClick={() => { setFeedback(null); setOutcome(current => current === value ? "normal" : value); }}
              >
                {label}
              </button>
            ))}
          </div>
          {outcome !== "normal" && outcome !== "a_walkover" && outcome !== "b_walkover" && (
            <p className="bc-muted">{tr("absenceSelectedHelp")}</p>
          )}
        </div>
        <label className="bc-check"><input type="checkbox" checked={expired} onChange={e => { setFeedback(null); setExpired(e.target.checked); }} /> {tr("timeExpired")}</label>
        {!canConfirm && <p className="bc-muted">{tr("resultConfirmationRequirements")}</p>}
        <p className="bc-muted">{tr("lastSavedScore")}: {m.score_a} × {m.score_b}</p>
        <div className="bc-actions"><button type="button" disabled={pending} onClick={() => void save(false)}>{pending ? tr("saving") : tr("saveProvisionalScore")}</button><button type="button" className="bc-primary" disabled={pending || !canConfirm} onClick={() => void save(true)}>{tr("confirmResult")}</button></div>
      </fieldset> : <><h3>{tr("exchangeHistory")}</h3><div className="bc-table-wrap"><table className="bc-history"><thead><tr><th>{tr("exchange")}</th><th className="bc-text-a"><AthleteIdentity name={names[m.a]} club={clubs[m.a]} /></th><th className="bc-text-b"><AthleteIdentity name={names[m.b]} club={clubs[m.b]} /></th><th>{tr("action")}</th><th>{tr("time")}</th></tr></thead><tbody>{m.exchanges.map((exchange, i) => <tr key={i}><td>{i + 1}</td><td className={exchange.side === "a" ? "bc-text-a" : ""}>{exchange.side === "a" ? exchange.points ?? pts(exchange) : 0}</td><td className={exchange.side === "b" ? "bc-text-b" : ""}>{exchange.side === "b" ? exchange.points ?? pts(exchange) : 0}</td><td>{tr(exchangeKinds[exchange.kind])}</td><td>{exchange.seconds == null ? "—" : `${exchange.seconds} s`}</td></tr>)}</tbody></table>{!m.exchanges.length && <p className="bc-muted">{tr("noExchangesRecorded")}</p>}</div></>}
      <MatchPenaltyList
        match={m}
        names={names}
        penalties={penalties}
        staff={admin}
        busy={pending}
        mutatePenalty={admin ? runPenalty : undefined}
      />
      {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "bc-error" : "bc-success"}>{feedback.cause ? tErrors(competitionErrorKey(feedback.cause)) : feedback.text}</p>}
      <div className="bc-video"><h3>{tr("matchVideo")}</h3>{m.video ? <a href={m.video} target="_blank" rel="noreferrer">{tr("watchOnYoutube")}</a> : <p className="bc-muted">{tr("videoNotYetAvailable")}</p>}{admin && <div className="bc-edit"><label>{tr("youtubeLink")}<input type="url" disabled={pending} value={video} placeholder="https://www.youtube.com/watch?v=..." onChange={e => setVideo(e.target.value)} /></label><label className="bc-check"><input type="checkbox" checked={consent} disabled={pending} onChange={e => setConsent(e.target.checked)} /> {tr("publicationOfTheVideoIsAuthorized")}</label><button type="button" disabled={pending || !!video && !consent} onClick={() => void saveVideo()}>{tr("saveLink")}</button></div>}</div>
    </section>
    </EditDialog>
  );
}
