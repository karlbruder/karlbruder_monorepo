import { useEffect, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { competitionErrorKey } from "@/features/brackets/utils/competition-errors";
import type { MatchExchange, Competition, Match, Penalty, Phase, Round } from "@/features/brackets/api/competition";
import { AthleteIdentity } from "@/features/brackets/components/athlete-identity";
import { MatchPenaltyList, type PenaltyChange } from "@/features/brackets/components/match-penalty-list";
import { matchResult } from "@/features/brackets/utils/match-result";
import { interruptingCompetitorIds, netMatchScore, yellowDeduction } from "@/features/brackets/utils/penalty-effects";
import { exchangeKinds, clubLabel, phaseLabel, type Act } from "@/features/brackets/utils/competition-view";
import { MatchClock } from "@/features/brackets/components/match-clock";
import { MatchTiming } from "@/features/brackets/components/match-timing";
import { elapsedSeconds, hasReachedDuration } from "@/features/brackets/utils/match-clock";
import { sameTimedActions } from "@/features/brackets/utils/exchange-time";
import { ActionTime } from "@/features/brackets/components/action-time";
import { OffsetTimeInput } from "@/features/brackets/components/offset-time-input";

export type MatchScoringProps = {
  m: Match;
  round: Round;
  phase: Phase;
  names: Record<string, string>;
  clubs: Record<string, string>;
  admin: boolean;
  act: Act;
  busy: boolean;
  points: Competition["state"]["points"];
  timeLimit?: number;
  penalties?: Penalty[];
  mutatePenalty?: (change: PenaltyChange) => Promise<unknown>;
  penaltyBusy?: boolean;
  unsavedRef?: RefObject<boolean>;
};

export function MatchScoring({
  m, round, phase, names, clubs, admin, act, busy, points, timeLimit = 180, penalties = [], mutatePenalty, penaltyBusy = false, unsavedRef,
}: MatchScoringProps) {
  const { t: tr } = useTranslation("competition");
  const { t: tErrors } = useTranslation("competitionErrors");
  const [exchanges, setExchanges] = useState<MatchExchange[]>(m.exchanges.map(({ side, kind, occurred_at }) => ({ side, kind, occurred_at })));
  const [video, setVideo] = useState(m.video);
  const [consent, setConsent] = useState(!!m.video);
  const [expired, setExpired] = useState(!!m.time_expired);
  const [outcome, setOutcome] = useState(m.outcome);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string; cause?: unknown } | null>(null);
  const [videoFeedback, setVideoFeedback] = useState<{ error: boolean; text: string; cause?: unknown } | null>(null);
  const [expiryTouched, setExpiryTouched] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const videoSaveInFlight = useRef(false);
  const base = { phase, round_number: round.number, match_id: m.id };
  const arena = round.arenas?.find(item => item.number === m.arena_number);
  const result = matchResult(m, penalties);
  const editable = admin && !m.confirmed && round.published && !round.closed;
  const durationSeconds = round.match_time_limit_seconds ?? timeLimit;
  const started = Boolean(m.started_at);
  const finished = Boolean(m.finished_at);
  const running = started && !finished;
  const canScore = started || finished || m.exchanges.length > 0 || m.confirmed;
  const limit = round.max_exchanges_per_match ?? 7;
  const control = round.control_points ?? 3;
  const pts = (exchange: MatchExchange) => (exchange.kind === "none" || exchange.kind === "inconclusive") ? 0 : exchange.kind === "control" ? control : points[exchange.kind];
  const update = (index: number, patch: Partial<MatchExchange>) => { setFeedback(null); setExchanges(old => old.map((item, i) => i === index ? { ...item, ...patch } : item)); };
  const score = (side: "a" | "b") => netMatchScore(exchanges, side, points, control, yellowDeduction(penalties, m.id, m[side]));
  const counted = exchanges.filter(exchange => exchange.kind !== "inconclusive").length;
  const interrupted = interruptingCompetitorIds(penalties, m);
  const deciding = phase === "final_ties" || phase === "tag_ties";
  const canConfirm = outcome !== "normal" || interrupted.size === 1 || expired || counted === limit
    || (deciding && counted > limit && score("a") !== score("b"));
  const resultReady = canConfirm && (outcome !== "normal" || canScore);
  const add = (side: MatchExchange["side"], kind: MatchExchange["kind"]) => {
    const occurredAt = new Date().toISOString();
    setFeedback(null);
    setExchanges(old => [...old, { side, kind, occurred_at: occurredAt }]);
  };
  const cardAttempt = useRef<{ key: string; occurred_at: string } | null>(null);
  const pending = busy || penaltyBusy;
  const scoreRequest = (confirmed: boolean) => ({
    ...base,
    action: "save_match",
    exchanges: exchanges.map(({ side, kind, occurred_at }) => ({ side, kind, occurred_at })),
    time_expired: expired,
    outcome,
    confirmed,
    video: m.video,
    publication_authorized: false,
  });
  const start = async () => {
    if (!editable || started || pending) return;
    setFeedback(null);
    try {
      await act({ ...base, action: "start_match" });
    } catch (err) { setFeedback({ error: true, text: "", cause: err }); }
  };
  const save = async (confirmed: boolean) => {
    if (!editable || pending) return;
    setFeedback(null);
    if (confirmed && outcome === "normal" && !canScore) { setFeedback({ error: true, text: tr("startMatchFirst") }); return; }
    if (confirmed && !canConfirm) { setFeedback({ error: true, text: tr("reachExchangeLimitOrSelectTimeExpired") }); return; }
    if (confirmed && !window.confirm(tr("confirmResultWarning"))) return;
    try {
      await act(scoreRequest(confirmed));
      setFeedback({ error: false, text: confirmed ? tr("resultConfirmedNotice") : tr("provisionalScoreSaved") });
    } catch (err) { setFeedback({ error: true, text: "", cause: err }); }
  };
  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [running]);
  useEffect(() => {
    if (!editable || !m.started_at || finished || expiryTouched || expired) return;
    if (hasReachedDuration(elapsedSeconds(m.started_at, now), durationSeconds)) setExpired(true);
  }, [editable, finished, expiryTouched, expired, now, durationSeconds, m.started_at]);
  const saveProvisionalScore = useRef(save);
  saveProvisionalScore.current = save;
  useEffect(() => {
    if (!editable) return;
    const saveWithKeyboardShortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      void saveProvisionalScore.current(false);
    };
    window.addEventListener("keydown", saveWithKeyboardShortcut);
    return () => window.removeEventListener("keydown", saveWithKeyboardShortcut);
  }, [editable]);
  const dirty = !sameTimedActions(exchanges, m.exchanges) || outcome !== m.outcome || (expiryTouched && expired !== !!m.time_expired);
  const unsaved = (editable && dirty) || (admin && video !== m.video);
  if (unsavedRef) unsavedRef.current = unsaved;
  const saveVideo = async (authorized = consent) => {
    if (!admin || pending || videoSaveInFlight.current || video === m.video) return;
    if (video && !authorized) {
      setVideoFeedback({ error: true, text: tErrors("videoAuthorizationRequired") });
      return;
    }
    videoSaveInFlight.current = true;
    setVideoFeedback(null);
    try {
      await act({ ...base, action: "video", video, publication_authorized: authorized || !video });
      setVideoFeedback({ error: false, text: tr("videoLinkSaved") });
    } catch (err) {
      setVideoFeedback({ error: true, text: "", cause: err });
    } finally {
      videoSaveInFlight.current = false;
    }
  };
  const reopen = async () => {
    if (!admin || !m.confirmed || pending) return;
    if (!window.confirm(tr("confirmReopenMatch"))) return;
    setFeedback(null);
    try {
      await act({ ...base, action: "reopen_match" });
      setFeedback({ error: false, text: tr("matchReopened") });
    } catch (err) { setFeedback({ error: true, text: "", cause: err }); }
  };
  const hasFightRecord = started || m.exchanges.length > 0 || penalties.some(penalty => penalty.match_id === m.id);
  const restart = async () => {
    if (!admin || m.confirmed || pending) return;
    if (!window.confirm(tr("confirmRestartMatch"))) return;
    setFeedback(null);
    try {
      await act({ ...base, action: "restart_match" });
      setExchanges([]);
      setOutcome("normal");
      setExpired(false);
      setExpiryTouched(false);
      setFeedback({ error: false, text: tr("matchRestarted") });
    } catch (err) { setFeedback({ error: true, text: "", cause: err }); }
  };
  const runPenalty = async (change: PenaltyChange) => {
    if (!mutatePenalty || pending) return;
    if (change.action === "create") {
      const { color, competitor_id } = change.body;
      if ((color === "red" || color === "black")
        && !window.confirm(tr(color === "red" ? "confirmRedCard" : "confirmBlackCard", { athlete: names[competitor_id] }))) return;
    }
    let attempt = change;
    if (change.action === "create") {
      const { competitor_id, color, deduction, phase: cardPhase } = change.body;
      const key = [competitor_id, color, deduction ?? "", cardPhase ?? ""].join("|");
      if (cardAttempt.current?.key !== key) cardAttempt.current = { key, occurred_at: change.body.occurred_at ?? new Date().toISOString() };
      attempt = { ...change, body: { ...change.body, occurred_at: cardAttempt.current.occurred_at } };
    }
    setFeedback(null);
    try {
      // Save first so the card sees the current exchanges.
      if (attempt.action === "create" && editable && dirty) await act(scoreRequest(false));
      await mutatePenalty(attempt);
      cardAttempt.current = null;
      setFeedback({ error: false, text: tr("penaltySaved") });
    } catch (err) {
      setFeedback({ error: true, text: "", cause: err });
      throw err;
    }
  };
  return (
    <section className="bc-detail" aria-label={tr("matchInformation")}>
      <div className="bc-detail-workstation">
        <div className="bc-detail-commands">
          <div className="bc-detail-commands-body">
          <div className="bc-detail-section">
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
          <div className="bc-row"><span className="bc-chip">{m.confirmed ? tr("resultConfirmed") : editable ? (started ? tr("inProgress") : tr("editingScore")) : m.exchanges.length ? tr("provisionalScore") : started ? tr("inProgress") : tr("awaitingMatch")}</span>
          </div>
          {admin && editable && !started && <div className="bc-row"><button type="button" className="bc-primary" disabled={pending} onClick={() => void start()}>{tr("startMatch")}</button></div>}
          {editable && !canScore && <p className="bc-muted">{tr("startMatchFirst")}</p>}
          <div className="bc-video">
            {admin ? <>
              <label className="bc-video-link">{tr("youtubeLink")}<input type="url" disabled={pending} value={video} placeholder="https://www.youtube.com/watch?v=..." onChange={e => { setVideo(e.target.value); setConsent(!!m.video && e.target.value === m.video); }} onBlur={() => void saveVideo()} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void saveVideo(); } }} /></label>
              <div className="bc-video-actions">
                {m.video && <a href={m.video} target="_blank" rel="noreferrer">{tr("watchOnYoutube")}</a>}
                <label className="bc-check"><input type="checkbox" checked={consent} disabled={pending} onChange={e => { setConsent(e.target.checked); if (e.target.checked) void saveVideo(true); }} /> {tr("publicationOfTheVideoIsAuthorized")}</label>
              </div>
              {videoFeedback && <p role={videoFeedback.error ? "alert" : "status"} className={videoFeedback.error ? "bc-error" : "bc-success"}>{videoFeedback.cause ? tErrors(competitionErrorKey(videoFeedback.cause)) : videoFeedback.text}</p>}
            </> : m.video ? <a href={m.video} target="_blank" rel="noreferrer">{tr("watchOnYoutube")}</a> : null}
          </div>
          {m.started_at && (admin
            ? <MatchClock startedAt={m.started_at} finishedAt={m.finished_at} durationSeconds={durationSeconds} now={now} adjustable={editable && running} disabled={pending} />
            : <MatchTiming startedAt={m.started_at} finishedAt={m.finished_at} now={now} />)}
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
          {admin && !m.confirmed && hasFightRecord && (
            <button type="button" disabled={pending || !round.published || round.closed} onClick={() => void restart()}>{tr("restartMatch")}</button>
          )}
          </div>
          {editable && <fieldset className="bc-edit bc-editor bc-detail-section" disabled={pending || !canScore}>
            <div className="bc-row"><h3>{tr("exchangesHeading")}</h3><span className="bc-chip">{tr("exchangesCounted", { counted, limit })}</span></div>
            <div className="bc-quick-grid">
              {(["a", "b"] as const).map(side => <div className={`bc-quick-side bc-quick-${side}`} key={side}><AthleteIdentity name={names[m[side]]} club={clubs[m[side]]} /><div className="bc-quick-buttons">{(["limbs", "torso", "head", "control"] as const).map(kind => <button key={kind} type="button" className={`bc-add-${side}`} disabled={counted >= limit && !deciding} onClick={() => add(side, kind)}>{tr(exchangeKinds[kind])} <b>+{kind === "control" ? control : points[kind]}</b></button>)}</div></div>)}
            </div>
            <div className="bc-neutral-actions"><button type="button" disabled={counted >= limit && !deciding} onClick={() => add("none", "none")}>{tr("noScore")}</button><button type="button" disabled={counted >= limit && !deciding} onClick={() => add("none", "inconclusive")}>{tr("restartExchange")}</button></div>
          </fieldset>}
          {round.published && <div className="bc-detail-section">
          <MatchPenaltyList
            match={m}
            names={names}
            penalties={penalties}
            staff={admin}
            busy={pending || !canScore}
            mutatePenalty={admin ? runPenalty : undefined}
            part="issue"
          />
          </div>}
          {editable && <fieldset className="bc-edit bc-editor bc-detail-section" disabled={pending}>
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
          </fieldset>}
          </div>
        </div>
        <div className="bc-detail-logs">
          <section className="bc-log-pane">
            {editable ? <>
              <h3>{tr("exchangeLog")}</h3>
              <div className="bc-exchange-log">{exchanges.map((exchange, i) => (<div className="bc-log-row" key={i}>
                <span className="bc-log-number">{i + 1}</span>
                <span className={`bc-log-side bc-log-${exchange.side}`}>{exchange.side === "none" ? tr("noOne") : names[m[exchange.side]]}</span>
                <span>{tr(exchangeKinds[exchange.kind])}</span><strong className={`bc-points-${exchange.side}`}>+{pts(exchange)}</strong>
                <OffsetTimeInput label={tr("exchangeTimeAria", { number: i + 1 })} startedAt={m.started_at} occurredAt={exchange.occurred_at} disabled={pending} onChange={occurredAt => update(i, { occurred_at: occurredAt })} />
                <button type="button" className="bc-icon-button bc-remove" disabled={pending} aria-label={tr("removeExchangeAria", { number: i + 1 })} onClick={() => { setFeedback(null); setExchanges(old => old.filter((_, j) => j !== i)); }}>
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h10M6 4V3h4v1m-5 2v6m3-6v6m3-6v6M4 4l.6 9h6.8L12 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              </div>))}{!exchanges.length && <p className="bc-muted">{tr("noExchangesRecorded")}</p>}</div>
            </> : <><h3>{tr("exchangeHistory")}</h3><div className="bc-table-wrap bc-exchange-log"><table className="bc-history"><thead><tr><th>{tr("exchange")}</th><th className="bc-text-a"><AthleteIdentity name={names[m.a]} club={clubs[m.a]} /></th><th className="bc-text-b"><AthleteIdentity name={names[m.b]} club={clubs[m.b]} /></th><th>{tr("action")}</th><th>{tr("time")}</th></tr></thead><tbody>{m.exchanges.map((exchange, i) => <tr key={i}><td>{i + 1}</td><td className={exchange.side === "a" ? "bc-text-a" : ""}>{exchange.side === "a" ? exchange.points ?? pts(exchange) : 0}</td><td className={exchange.side === "b" ? "bc-text-b" : ""}>{exchange.side === "b" ? exchange.points ?? pts(exchange) : 0}</td><td>{tr(exchangeKinds[exchange.kind])}</td><td><ActionTime startedAt={m.started_at} occurredAt={exchange.occurred_at} /></td></tr>)}</tbody></table>{!m.exchanges.length && <p className="bc-muted">{tr("noExchangesRecorded")}</p>}</div></>}
          </section>
          <MatchPenaltyList
            match={m}
            names={names}
            penalties={penalties}
            staff={admin}
            busy={pending || !canScore}
            mutatePenalty={admin ? runPenalty : undefined}
            part="log"
          />
        </div>
      </div>
      {editable && <fieldset className="bc-edit bc-editor bc-match-finish" disabled={pending}>
        {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "bc-error" : "bc-success"}>{feedback.cause ? tErrors(competitionErrorKey(feedback.cause)) : feedback.text}</p>}
        <label className="bc-check"><input type="checkbox" checked={expired} onChange={e => { setFeedback(null); setExpiryTouched(true); setExpired(e.target.checked); }} /> {tr("timeExpired")}</label>
        {!canConfirm && <p className="bc-muted">{tr("resultConfirmationRequirements")}</p>}
        <p className="bc-muted">{tr("lastSavedScore")}: {m.score_a} × {m.score_b}</p>
        <div className="bc-actions">
          <button type="button" disabled={pending} onClick={() => void save(false)}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.5h8.2L13.5 5v8.5H3zM5 2.5v4h6v-4M5 13.5v-4h6v4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
            {pending ? tr("saving") : tr("saveProvisionalScore")}
          </button>
          <button type="button" className="bc-primary" disabled={pending || !resultReady} onClick={() => void save(true)}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.2 6.4 11l6.1-6.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {tr("confirmResult")}
          </button>
        </div>
      </fieldset>}
    </section>
  );
}
