import { useTranslation } from "react-i18next";
import type { Match, Penalty } from "@/features/brackets/api/schemas";
import { clubLabel } from "@/features/brackets/utils/bracket-view";
import { matchResult } from "@/features/brackets/utils/match-result";

export function MatchResultBanner({ m, names, clubs, penalties }: {
  m: Match;
  names: Record<string, string>;
  clubs: Record<string, string>;
  penalties: Penalty[];
}) {
  const { t: tr } = useTranslation("bracket");
  const result = matchResult(m, penalties);
  if (!result) return null;
  return <div className={`bc-match-result bc-match-result-${result.kind}`} role="status">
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
  </div>;
}
