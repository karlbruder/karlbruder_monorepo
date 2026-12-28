import { useTranslation } from "react-i18next";
import type { Match, Penalty } from "@/features/brackets/api/schemas";
import { AthleteIdentity } from "@/features/brackets/components/athlete-identity";
import { interruptingCompetitorIds } from "@/features/brackets/utils/penalty-effects";

/** The two scores, followed by the notice for a card that interrupts the match. */
export function MatchScoreboard({ m, names, clubs, penalties, scoreA, scoreB }: {
  m: Match;
  names: Record<string, string>;
  clubs: Record<string, string>;
  penalties: Penalty[];
  scoreA: number;
  scoreB: number;
}) {
  const { t: tr } = useTranslation("bracket");
  const interrupted = interruptingCompetitorIds(penalties, m);
  return <>
    <div className="bc-score bc-scoreboard" aria-live="polite">
      <div className="bc-score-side bc-side-a"><small>{tr("athleteARed")}</small><AthleteIdentity name={names[m.a]} club={clubs[m.a]} /><strong>{scoreA}</strong></div>
      <span className="bc-versus">×</span>
      <div className="bc-score-side bc-side-b"><small>{tr("athleteBGreen")}</small><AthleteIdentity name={names[m.b]} club={clubs[m.b]} /><strong>{scoreB}</strong></div>
    </div>
    {interrupted.size === 1 && (
      <p className="bc-locked" role="status">{tr("interruptingCardNotice", { athlete: names[[...interrupted][0]] })}</p>
    )}
  </>;
}
