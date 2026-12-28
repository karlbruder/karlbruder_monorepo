import { useTranslation } from "react-i18next";
import { PenaltyCardControl } from "@/features/brackets/staff/components/penalty-card-control";
import type { Match, PenaltyColor } from "@/features/brackets/api/schemas";
import type { PenaltyActions } from "@/features/brackets/staff/types/penalty-actions";

export function PenaltyIssuePanel({ match, names, busy, penaltyActions }: {
  match: Match; names: Record<string, string>; busy: boolean; penaltyActions: PenaltyActions;
}) {
  const { t: tr } = useTranslation("bracket");
  return (
    <section className="bc-penalties bc-penalties-issue" aria-labelledby="bc-penalty-issue-title">
      <h3 id="bc-penalty-issue-title">{tr("issueCardsHeading")}</h3>
      <div className="bc-penalty-athletes">
        {(["a", "b"] as const).map(side => {
          const athleteId = match[side];
          const athlete = `${names[athleteId]} (${tr("athlete")} ${side.toUpperCase()})`;
          return (
            <section className="bc-penalty-athlete" key={side} aria-label={`${tr("penalties")} ${athlete}`}>
              <strong>{names[athleteId]} <small>· {tr("athleteLabel")} {side.toUpperCase()}</small></strong>
              <AthleteCardChoices athleteId={athleteId} athlete={athlete} busy={busy || match.confirmed} penaltyActions={penaltyActions} />
            </section>
          );
        })}
      </div>
    </section>
  );
}

function AthleteCardChoices({
  athleteId,
  athlete,
  busy,
  penaltyActions,
}: {
  athleteId: number;
  athlete: string;
  busy: boolean;
  penaltyActions: PenaltyActions;
}) {
  const issue = (color: PenaltyColor, deduction: number | null) => {
    if (busy) return;
    const issuedAt = new Date().toISOString();
    void penaltyActions.create({
      competitor_id: athleteId,
      color,
      deduction,
      reason: null,
      issued_at: issuedAt,
    }).catch(() => {});
  };
  return (
    <div className="bc-penalty-issue">
      <div className="bc-penalty-choices">
        {(["white", "black", "yellow", "red"] as const).map(color => <PenaltyCardControl key={color} color={color} athlete={athlete} disabled={busy} onChange={amount => issue(color, amount)} />)}
      </div>
    </div>
  );
}
