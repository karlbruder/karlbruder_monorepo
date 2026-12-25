import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Match, Penalty, Round } from "@/features/brackets/api/competition";
import { AthleteIdentity } from "@/features/brackets/components/athlete-identity";
import { matchResult } from "@/features/brackets/utils/match-result";
import { elapsedSeconds, formatSignedClock } from "@/features/brackets/utils/match-clock";

export function MatchCard({ match, names, clubs, penalties, onClick }: {
  match: Match;
  names: Record<string, string>;
  clubs: Record<string, string>;
  penalties?: Penalty[];
  onClick: () => void;
}) {
  const { t: tr } = useTranslation("competition");
  const status = match.confirmed ? "done" : match.exchanges.length || match.started_at ? "live" : "waiting";
  const result = matchResult(match, penalties);
  const winner = result?.kind === "win" ? result.side : null;
  const running = Boolean(match.started_at) && !match.finished_at;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [running]);
  return <button type="button" className={`bc-match bc-match-${status}`} onClick={onClick}>
    <small className={`bc-match-status bc-status-${status}`}>{match.confirmed ? tr("resultConfirmed") : match.exchanges.length ? tr("provisionalScore") : match.started_at ? tr("inProgress") : tr("awaitingMatch")}</small>
    <span className={`bc-match-fighter bc-fighter-a ${winner === "a" ? "bc-winner" : ""}`}><AthleteIdentity name={names[match.a]} club={clubs[match.a]} winner={winner === "a"} /><strong>{status === "waiting" ? "—" : match.score_a}</strong></span>
    <span className={`bc-match-fighter bc-fighter-b ${winner === "b" ? "bc-winner" : ""}`}><AthleteIdentity name={names[match.b]} club={clubs[match.b]} winner={winner === "b"} /><strong>{status === "waiting" ? "—" : match.score_b}</strong></span>
    {match.started_at && <small className="bc-match-duration">{tr("matchDuration")}: {formatSignedClock(Math.max(0, elapsedSeconds(match.started_at, now, match.finished_at)))}</small>}
    <small className="bc-match-footer">{tr("viewDetails")} <span aria-hidden="true">→</span></small>
  </button>;
}

export function RoundCard({ round, onClick }: { round: Round; onClick: () => void }) {
  const { t: tr } = useTranslation("competition");
  const done = round.matches.filter(m => m.confirmed).length;
  const total = round.matches.length;
  const status = round.closed ? "done" : round.published ? "live" : "waiting";
  return <button type="button" className={`bc-round bc-round-${status}`} onClick={onClick}>
    <div className="bc-round-top"><span className="bc-round-number">{String(round.number).padStart(2, "0")}</span><small className={`bc-match-status bc-status-${status}`}>{round.closed ? tr("closed") : round.published ? tr("inProgress") : tr("draft")}</small></div>
    <strong>{tr("round")} {round.number}</strong><span className="bc-round-count">{tr("matchesCompleted", { done, total })}{round.arenas?.length ? ` · ${round.arenas.length} ${round.arenas.length === 1 ? "arena" : "arenas"}` : ""}</span>
    <progress className="bc-round-progress" value={done} max={Math.max(1, total)} aria-label={tr("roundMatchesCompleted", { round: round.number, done, total })} />
    <small className="bc-round-link">{tr("viewMatches")}</small>
  </button>;
}
