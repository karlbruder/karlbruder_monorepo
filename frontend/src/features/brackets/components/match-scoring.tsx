import { useCallback, useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { MatchExchange, Bracket, Match, Penalty, Phase, Round } from "@/features/brackets/api/bracket";
import { AthleteIdentity } from "@/features/brackets/components/athlete-identity";
import { MatchPenaltyList, type PenaltyChange } from "@/features/brackets/components/match-penalty-list";
import { matchResult } from "@/features/brackets/utils/match-result";
import { interruptingCompetitorIds, netMatchScore, yellowDeduction } from "@/features/brackets/utils/penalty-effects";
import { exchangeKinds, clubLabel, phaseLabel, isScorelessExchangeKind, scorelessExchangeKinds, type Act } from "@/features/brackets/utils/bracket-view";
import { MatchClock } from "@/features/brackets/components/match-clock";
import { MatchTiming } from "@/features/brackets/components/match-timing";
import { elapsedSeconds, formatSignedClock, hasReachedDuration } from "@/features/brackets/utils/match-clock";
import { sameTimedActions } from "@/features/brackets/utils/exchange-time";
import { MatchToast } from "@/features/brackets/components/match-toast";
import { bracketErrorKey } from "@/features/brackets/utils/bracket-errors";
import type { MatchFeedback } from "@/features/brackets/types/match-feedback";
import { MatchActionLog } from "@/features/brackets/components/match-action-log";

export type MatchScoringProps = {
  m: Match;
  round: Round;
  phase: Phase;
  names: Record<string, string>;
  clubs: Record<string, string>;
  admin: boolean;
  act: Act;
  busy: boolean;
  points: Bracket["state"]["points"];
  timeLimit?: number;
  penalties?: Penalty[];
  mutatePenalty?: (change: PenaltyChange) => Promise<unknown>;
  penaltyBusy?: boolean;
  unsavedRef?: RefObject<boolean>;
  onBack?: () => void;
};

export function MatchScoring({
  m, round, phase, names, clubs, admin, act, busy, points, timeLimit = 180, penalties = [], mutatePenalty, penaltyBusy = false, unsavedRef, onBack,
}: MatchScoringProps) {
  const { t: tr } = useTranslation("bracket");
  const { t: tErrors } = useTranslation("bracketErrors");
  const [exchanges, setExchanges] = useState<MatchExchange[]>(m.exchanges.map(({ side, kind, occurred_at }) => ({ side, kind, occurred_at })));
  const [savingExchange, setSavingExchange] = useState(false);
  const exchangeSaveInFlight = useRef(false);
  const savedExchanges = useRef(exchanges);
  const acceptedScore = useRef({ outcome: m.outcome, expired: !!m.time_expired });
  const [video, setVideo] = useState(m.video);
  const [consent, setConsent] = useState(true);
  const [expired, setExpired] = useState(!!m.time_expired);
  const [outcome, setOutcome] = useState(m.outcome);
  const [feedback, setFeedback] = useState<MatchFeedback | null>(null);
  const dismissFeedback = useCallback(() => setFeedback(null), []);
  const confirmationHelpId = useId();
  const [showConfirmationHelp, setShowConfirmationHelp] = useState(false);
  const [saveFailure, setSaveFailure] = useState<{ cause: unknown; confirmed: boolean; exchanges: MatchExchange[] } | null>(null);
  const [saveFailureDismissed, setSaveFailureDismissed] = useState(false);
  const dismissSaveFailure = useCallback(() => setSaveFailureDismissed(true), []);
  const stale = !!saveFailure && (m.confirmed || round.closed || !round.published
    || bracketErrorKey(saveFailure.cause) === "staleBracketData"
    || (!sameTimedActions(m.exchanges, savedExchanges.current) && !sameTimedActions(m.exchanges, saveFailure.exchanges))
    || (m.outcome !== acceptedScore.current.outcome && m.outcome !== outcome)
    || (!!m.time_expired !== acceptedScore.current.expired && !!m.time_expired !== expired));
  const saveErrorFeedback = useMemo(() => saveFailure ? { error: true, text: tr("scoreSaveFailedHelp"), cause: saveFailure.cause } : null, [saveFailure, tr]);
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
  const canScore = started || m.exchanges.length > 0 || m.confirmed;
  const limit = round.max_exchanges_per_match ?? 7;
  const control = round.control_points ?? 3;
  const pts = (exchange: MatchExchange) => isScorelessExchangeKind(exchange.kind) ? 0 : exchange.kind === "control" ? control : points[exchange.kind];
  const update = (index: number, patch: Partial<MatchExchange>) => persistExchanges(exchanges.map((item, i) => i === index ? { ...item, ...patch } : item));
  const score = (side: "a" | "b") => netMatchScore(exchanges, side, points, control, yellowDeduction(penalties, m.id, m[side]));
  const counted = exchanges.length;
  const interrupted = interruptingCompetitorIds(penalties, m);
  const deciding = phase === "final_ties" || phase === "tag_ties";
  const canConfirm = outcome !== "normal" || interrupted.size === 1 || expired || counted === limit
    || (deciding && counted > limit && score("a") !== score("b"));
  const resultReady = canConfirm && (outcome !== "normal" || canScore);
  const add = (side: MatchExchange["side"], kind: MatchExchange["kind"]) => {
    const occurredAt = new Date().toISOString();
    void persistExchanges([...exchanges, { side, kind, occurred_at: occurredAt }]);
  };
  const pending = busy || penaltyBusy || savingExchange;
  const scoreRequest = (confirmed: boolean, entries = exchanges) => ({
    ...base,
    action: "save_match",
    exchanges: entries.map(({ side, kind, occurred_at }) => ({ side, kind, occurred_at })),
    time_expired: expired,
    outcome,
    confirmed,
    video: m.video,
    publication_authorized: false,
  });
  const persistExchanges = async (entries: MatchExchange[]) => {
    if (!editable || pending || stale || exchangeSaveInFlight.current) return;
    exchangeSaveInFlight.current = true;
    setSavingExchange(true);
    setSaveFailureDismissed(false);
    setFeedback(null);
    setExchanges(entries);
    try {
      await act(scoreRequest(false, entries));
      savedExchanges.current = entries;
      acceptedScore.current = { outcome, expired };
      setSaveFailure(null);
    } catch (cause) {
      setSaveFailure({ cause, confirmed: false, exchanges: entries });
    } finally {
      exchangeSaveInFlight.current = false;
      setSavingExchange(false);
    }
  };
  const start = async () => {
    if (!editable || started || pending) return;
    setFeedback(null);
    try {
      await act({ ...base, action: "start_match" });
    } catch (err) { setFeedback({ error: true, text: "", cause: err }); }
  };
  const confirmResult = async () => {
    if (!editable || pending) return;
    setFeedback(null);
    if (outcome === "normal" && !canScore) { setFeedback({ error: true, text: tr("startMatchFirst") }); return; }
    if (!canConfirm) { setFeedback({ error: true, text: tr("reachExchangeLimitOrSelectTimeExpired") }); return; }
    if (!window.confirm(tr("confirmResultWarning"))) return;
    try {
      await act(scoreRequest(true));
      setSaveFailure(null);
      setFeedback({ error: false, text: tr("resultConfirmedNotice") });
    } catch (err) { setSaveFailure({ cause: err, confirmed: true, exchanges }); }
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
  const dirty = !sameTimedActions(exchanges, savedExchanges.current) || outcome !== m.outcome || (expiryTouched && expired !== !!m.time_expired);
  const unsaved = savingExchange || !!saveFailure || (editable && dirty) || (admin && video !== m.video);
  if (unsavedRef) unsavedRef.current = unsaved;
  const saveVideo = async (authorized = consent) => {
    if (!admin || pending || videoSaveInFlight.current || video === m.video) return;
    if (video && !authorized) {
      setFeedback({ error: true, text: tErrors("videoAuthorizationRequired") });
      return;
    }
    videoSaveInFlight.current = true;
    setFeedback(null);
    try {
      await act({ ...base, action: "video", video, publication_authorized: authorized || !video });
      setFeedback({ error: false, text: tr("videoLinkSaved") });
    } catch (err) {
      setFeedback({ error: true, text: "", cause: err });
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
  const hasFightRecord = started || finished || m.exchanges.length > 0 || penalties.some(penalty => penalty.match_id === m.id);
  const restart = async () => {
    if (!admin || m.confirmed || pending) return;
    if (!window.confirm(tr("confirmRestartMatch"))) return;
    setFeedback(null);
    try {
      await act({ ...base, action: "restart_match" });
      setSaveFailure(null);
      setExchanges([]);
      savedExchanges.current = [];
      acceptedScore.current = { outcome: "normal", expired: false };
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
    <>
      <header className="bc-match-header">
        <div className="bc-match-heading"><h2 aria-label={`${names[m.a] ?? tr("athleteARed")} × ${names[m.b] ?? tr("athleteBGreen")}`}><span>{names[m.a] ?? tr("athleteARed")}</span><span className="bc-match-header-score" role="status" aria-label={tr("matchScore")}><span className="bc-text-a">{editable ? score("a") : m.score_a}</span><span aria-hidden="true">:</span><span className="bc-text-b">{editable ? score("b") : m.score_b}</span></span><span>{names[m.b] ?? tr("athleteBGreen")}</span></h2>
          <p className="bc-muted">
            {tr(phaseLabel(phase))} · {tr("round")} {round.number}
            {arena && ` · Arena ${arena.number}`}
            {admin && arena?.judge_name && ` · ${tr("judge")}: ${arena.judge_name}`}
          </p>
          <div className="bc-row"><span className="bc-chip">{m.confirmed ? tr("resultConfirmed") : editable ? (started ? tr("inProgress") : tr("editingScore")) : m.exchanges.length ? tr("provisionalScore") : started ? tr("inProgress") : tr("awaitingMatch")}</span>
          </div>
        </div>
        <div className="bc-match-header-clock">
          {m.started_at && (admin
            ? <MatchClock startedAt={m.started_at} finishedAt={m.finished_at} durationSeconds={durationSeconds} now={now} adjustable={editable && running} disabled={pending} />
            : <MatchTiming startedAt={m.started_at} finishedAt={m.finished_at} now={now} />)}
          {!started && <div className="bc-match-clock"><strong>{formatSignedClock(durationSeconds)}</strong>{admin && editable && <button type="button" className="bc-primary" disabled={pending || finished} onClick={() => void start()}>{tr("startMatch")}</button>}</div>}
        </div>
        <button className="bc-match-back" type="button" aria-label={tr("backToBracket")} title={tr("backToBracket")} disabled={pending} onClick={onBack}><span aria-hidden="true">← </span>{tr("back")}</button>
      </header>
    <section className="bc-detail" aria-label={tr("matchInformation")}>
      {saveFailure && !saveFailureDismissed && saveErrorFeedback ? <MatchToast feedback={saveErrorFeedback} title={tr("scoreSaveFailed")} onDismiss={dismissSaveFailure}
        action={{ label: stale ? tr("refreshMatch") : pending ? tr("saving") : tr("retryScoreSave"), disabled: pending, onClick: () => stale ? window.location.reload() : void (saveFailure.confirmed ? confirmResult() : persistExchanges(saveFailure.exchanges)) }} />
        : feedback && <MatchToast feedback={feedback} onDismiss={dismissFeedback} />}
      <div className="bc-detail-workstation">
        <div className="bc-detail-commands">
          <div className="bc-detail-commands-body" role="region" aria-label={tr("matchInformation")} tabIndex={0}>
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
          {editable && <fieldset className="bc-edit bc-editor bc-detail-section" disabled={pending || stale || !canScore}>
            <div className="bc-row"><h3>{tr("exchangesHeading")}</h3><span className="bc-chip">{tr("exchangesCounted", { counted, limit })}</span></div>
            <div className="bc-quick-grid">
              {(["a", "b"] as const).map(side => <div className={`bc-quick-side bc-quick-${side}`} key={side}><AthleteIdentity name={names[m[side]]} club={clubs[m[side]]} /><div className="bc-quick-buttons">{(["limbs", "torso", "head", "control"] as const).map(kind => <button key={kind} type="button" className={`bc-add-${side}`} disabled={counted >= limit && !deciding} onClick={() => add(side, kind)}>{tr(exchangeKinds[kind])} <b>+{kind === "control" ? control : points[kind]}</b></button>)}</div></div>)}
            </div>
            <div className="bc-neutral-actions">{scorelessExchangeKinds.map(kind => <button key={kind} type="button" disabled={counted >= limit && !deciding} onClick={() => add("none", kind)}>{tr(exchangeKinds[kind])}</button>)}</div>
          </fieldset>}
          {round.published && <div className="bc-detail-section">
          <MatchPenaltyList
            match={m}
            names={names}
            penalties={penalties}
            staff={admin}
            busy={pending || !!saveFailure || !canScore}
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
          {(admin || m.video) && <details className="bc-match-video">
            <summary>{tr("matchVideo")}</summary>
          <div className="bc-video">
            {admin ? <>
              <label className="bc-video-link">{tr("youtubeLink")}<input type="url" disabled={pending} value={video} placeholder="https://www.youtube.com/watch?v=..." onChange={e => { setVideo(e.target.value); }} onBlur={() => void saveVideo()} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void saveVideo(); } }} /></label>
              <div className="bc-video-actions">
                {m.video && <a href={m.video} target="_blank" rel="noreferrer">{tr("watchOnYoutube")}</a>}
                <label className="bc-check"><input type="checkbox" checked={consent} disabled={pending} onChange={e => { setConsent(e.target.checked); if (e.target.checked) void saveVideo(true); }} /> {tr("publicationOfTheVideoIsAuthorized")}</label>
              </div>
            </> : m.video ? <a href={m.video} target="_blank" rel="noreferrer">{tr("watchOnYoutube")}</a> : null}
          </div>
          </details>}
          </div>
        </div>
        <div className="bc-detail-logs" role="region" aria-label={tr("matchActionLog")} tabIndex={0}>
          <MatchActionLog
            match={m}
            exchanges={editable ? exchanges : m.exchanges}
            names={names}
            penalties={penalties}
            staff={admin}
            editable={editable}
            busy={pending || !!saveFailure || !canScore}
            pointsFor={exchange => editable ? pts(exchange) : exchange.points ?? pts(exchange)}
            onUpdate={update}
            onRemove={index => { void persistExchanges(exchanges.filter((_, i) => i !== index)); }}
            mutatePenalty={admin ? runPenalty : undefined}
          />
        </div>
      </div>
      {editable && <fieldset className="bc-edit bc-editor bc-match-finish" disabled={pending}>
        <div className="bc-match-save-summary">
          <label className="bc-check"><input type="checkbox" checked={expired} onChange={e => { setFeedback(null); setExpiryTouched(true); setExpired(e.target.checked); }} /> {tr("timeExpired")}</label>
          <div className="bc-autosave-status"><p className="bc-muted" role="status">{savingExchange ? tr("saving") : saveFailure ? tr("scoreSaveFailed") : tr("changesSaved")}</p>{saveFailure && saveFailureDismissed && <button type="button" disabled={pending} onClick={() => setSaveFailureDismissed(false)}>{tr("reviewSaveFailure")}</button>}</div>
        </div>
        <div className="bc-actions">
          <span className="bc-confirm-action" role={!resultReady ? "group" : undefined} tabIndex={!resultReady ? 0 : undefined} aria-label={!resultReady ? tr("confirmResult") : undefined} aria-describedby={!resultReady ? confirmationHelpId : undefined}
            onMouseEnter={() => setShowConfirmationHelp(true)} onMouseLeave={() => setShowConfirmationHelp(false)}
            onFocus={() => setShowConfirmationHelp(true)} onBlur={() => setShowConfirmationHelp(false)}
            onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setShowConfirmationHelp(false); } }}>
          <button type="button" className="bc-primary" aria-describedby={!resultReady ? confirmationHelpId : undefined} disabled={pending || !!saveFailure || !resultReady} onClick={() => void confirmResult()}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.2 6.4 11l6.1-6.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {tr("confirmResult")}
          </button>
          {!resultReady && <span id={confirmationHelpId} role="tooltip" className="bc-confirm-tooltip" hidden={!showConfirmationHelp}>{tr(!canScore ? "startMatchFirst" : "resultConfirmationRequirements")}</span>}
          </span>
        </div>
      </fieldset>}
    </section>
    </>
  );
}
