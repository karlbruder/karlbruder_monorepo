import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Bracket, Match, Penalty, Phase, Round } from "@/features/brackets/api/schemas";
import { MatchActionLog } from "@/features/brackets/components/match-action-log";
import { MatchHeader } from "@/features/brackets/components/match-header";
import { MatchResultBanner } from "@/features/brackets/components/match-result-banner";
import { MatchScoreboard } from "@/features/brackets/components/match-scoreboard";
import { MatchTiming } from "@/features/brackets/components/match-timing";
import { exchangePoints } from "@/features/brackets/utils/bracket-view";
import { formatSignedClock } from "@/features/brackets/utils/match-clock";

/** The read-only match page for the audience. */
export function MatchView({ m, round, phase, names, clubs, points, timeLimit = 180, penalties = [], onBack }: {
  m: Match;
  round: Round;
  phase: Phase;
  names: Record<string, string>;
  clubs: Record<string, string>;
  points: Bracket["state"]["points"];
  timeLimit?: number;
  penalties?: Penalty[];
  onBack: () => void;
}) {
  const { t: tr } = useTranslation("bracket");
  const [now, setNow] = useState(() => Date.now());
  const running = Boolean(m.started_at) && !m.finished_at;
  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [running]);
  const status = m.confirmed ? tr("resultConfirmed") : m.exchanges.length ? tr("provisionalScore") : m.started_at ? tr("inProgress") : tr("awaitingMatch");
  return (
    <section className="bc-match-page">
      <MatchHeader m={m} round={round} phase={phase} names={names} scoreA={m.score_a} scoreB={m.score_b} status={status} onBack={onBack}
        clock={m.started_at
          ? <MatchTiming startedAt={m.started_at} finishedAt={m.finished_at} now={now} />
          : <div className="bc-match-clock"><strong>{formatSignedClock(round.match_time_limit_seconds ?? timeLimit)}</strong></div>} />
      <section className="bc-detail" aria-label={tr("matchInformation")}>
        <div className="bc-detail-workstation">
          <div className="bc-detail-commands">
            <div className="bc-detail-commands-body" role="region" aria-label={tr("matchInformation")} tabIndex={0}>
              <div className="bc-detail-section">
                <MatchResultBanner m={m} names={names} clubs={clubs} penalties={penalties} />
                <MatchScoreboard m={m} names={names} clubs={clubs} penalties={penalties} scoreA={m.score_a} scoreB={m.score_b} />
              </div>
              {/* Empty on purpose. It draws the divider under the score. */}
              {round.published && <div className="bc-detail-section"></div>}
              {m.video && <details className="bc-match-video">
                <summary>{tr("matchVideo")}</summary>
                <div className="bc-video"><a href={m.video} target="_blank" rel="noreferrer">{tr("watchOnYoutube")}</a></div>
              </details>}
            </div>
          </div>
          <div className="bc-detail-logs" role="region" aria-label={tr("matchActionLog")} tabIndex={0}>
            <MatchActionLog match={m} exchanges={m.exchanges} names={names} penalties={penalties}
              pointsFor={exchange => exchange.points ?? exchangePoints(exchange.kind, points, round.control_points ?? 3)} />
          </div>
        </div>
      </section>
    </section>
  );
}
