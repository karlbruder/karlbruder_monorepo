import { PenaltyCardControl } from "@/features/brackets/staff/components/penalty-card-control";
import { useState } from "react";
import { PenaltyEditDialog } from "@/features/brackets/staff/components/penalty-edit-dialog";
import { useTranslation } from "react-i18next";
import type { Match, Penalty, PenaltyColor } from "@/features/brackets/api/schemas";
import type { PenaltyActions } from "@/features/brackets/staff/types/penalty-actions";
import { matchPenalties, yellowDeduction, redDeductionForMatch } from "@/features/brackets/utils/penalty-effects";
import { ActionTime } from "@/features/brackets/components/action-time";
import type { PenaltyTiming } from "@/features/brackets/staff/components/penalty-edit-dialog";

function colorLabel(color: PenaltyColor, tr: (key: string) => string) {
  if (color === "white") return tr("white");
  if (color === "yellow") return tr("yellow");
  if (color === "red") return tr("red");
  return tr("black");
}

export function MatchPenaltyList({
  match,
  names,
  penalties,
  staff,
  busy,
  penaltyActions,
  part = "all",
}: {
  match: Match;
  names: Record<string, string>;
  penalties: Penalty[];
  staff: boolean;
  busy: boolean;
  penaltyActions?: PenaltyActions;
  part?: "all" | "issue" | "log";
}) {
  const { t: tr } = useTranslation("bracket");
  const current = matchPenalties(penalties, match.id);
  const frozen = busy || match.confirmed;
  const showIssue = part !== "log" && staff && !!penaltyActions;
  const showLog = part !== "issue";
  const heading = part === "issue" ? tr("issueCardsHeading") : part === "log" ? tr("recordedCardsHeading") : tr("penaltiesHeading");
  const headingId = part === "issue" ? "bc-penalty-issue-title" : part === "log" ? "bc-penalty-log-title" : "bc-penalties-title";
  if (part === "issue" && !showIssue) return null;
  return (
    <section className={`bc-penalties bc-penalties-${part}`} aria-labelledby={headingId}>
      <h3 id={headingId}>{heading}</h3>
      {part === "all" && <p className="bc-muted bc-penalty-help">{tr("penaltyListHelp")}</p>}
      {showLog && part === "log" ? (
        <div className="bc-table-wrap bc-penalty-log">
          <table className="bc-history bc-operation-log" aria-label={heading}>
          <thead><tr>{["card", "athleteLabel", "action", "logPoints", "time", ...(staff && penaltyActions ? ["logActions"] : [])].map(key => <th key={key} scope="col">{tr(key)}</th>)}</tr></thead>
          <tbody>
          {!current.length && <tr><td colSpan={staff && penaltyActions ? 6 : 5}>{tr("noPenaltiesRecorded")}</td></tr>}
          {current.map(penalty => {
            const side = penalty.competitor_id === match.a ? "a" : "b";
            const athlete = `${names[penalty.competitor_id]} (${tr("athlete")} ${side.toUpperCase()})`;
            return (
              <PenaltyRow
                key={penalty.id}
                penalty={penalty}
                athlete={athlete}
                athleteName={names[penalty.competitor_id]}
                staff={staff}
                busy={frozen}
                penaltyActions={penaltyActions}
                timing={{ startedAt: match.started_at ?? null, locked: match.confirmed }}
                layout="log"
              />
            );
          })}
          </tbody></table>
        </div>
      ) : (
        <div className="bc-penalty-athletes">
          {(["a", "b"] as const).map(side => {
            const athleteId = match[side];
            const athlete = `${names[athleteId]} (${tr("athlete")} ${side.toUpperCase()})`;
            const athletePenalties = current.filter(penalty => penalty.competitor_id === athleteId);
            return (
              <section className="bc-penalty-athlete" key={side} aria-label={`${tr("penalties")} ${athlete}`}>
                <strong>{names[athleteId]} <small>· {tr("athleteLabel")} {side.toUpperCase()}</small></strong>
                {showLog && (
                  <p className="bc-muted">
                    {tr("matchCardTotals", {
                      yellow: athletePenalties.filter(penalty => penalty.color === "yellow").length,
                      yellowDeduction: yellowDeduction(penalties, match.id, athleteId),
                      red: athletePenalties.filter(penalty => penalty.color === "red").length,
                      redDeduction: redDeductionForMatch(penalties, match.id, athleteId),
                    })}
                  </p>
                )}
                {showLog && !athletePenalties.length && <p className="bc-empty">{tr("noPenaltiesRecorded")}</p>}
                {showLog && athletePenalties.map(penalty => (
                  <PenaltyRow
                    key={penalty.id}
                    penalty={penalty}
                    athlete={athlete}
                    staff={staff}
                    busy={frozen}
                    penaltyActions={penaltyActions}
                    timing={{ startedAt: match.started_at ?? null, locked: match.confirmed }}
                  />
                ))}
                {showIssue && penaltyActions && (
                  <PenaltyIssuePanel
                    athleteId={athleteId}
                    athlete={athlete}
                    busy={frozen}
                    penaltyActions={penaltyActions}
                  />
                )}
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}

function PenaltyRow({
  penalty,
  athlete,
  athleteName,
  staff,
  busy,
  penaltyActions,
  timing,
  layout = "card",
}: {
  penalty: Penalty;
  athlete: string;
  athleteName?: string;
  staff: boolean;
  busy: boolean;
  penaltyActions?: PenaltyActions;
  timing?: PenaltyTiming;
  layout?: "card" | "log";
}) {
  const { t: tr } = useTranslation("bracket");
  const [editing, setEditing] = useState(false);
  const label = penalty.color === "white" ? tr("whiteCard") : `${tr("card")} ${colorLabel(penalty.color, tr)}`;
  const actions = staff && penaltyActions ? <>
    <div className="bc-actions">
      <button type="button" className="bc-icon-button" disabled={busy} aria-label={tr("editPenalty")} onClick={() => setEditing(true)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.5 2.5 13.5 4.5 6 12H4v-2zM10.2 3.8l2 2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <button type="button" className="bc-icon-button" disabled={busy} aria-label={tr("deletePenalty")} onClick={() => {
        if (!window.confirm(tr("confirmDeletePenalty", { color: colorLabel(penalty.color, tr), athlete }))) return;
        void penaltyActions.remove(penalty.id);
      }}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h10M6 4V3h4v1m-5 2v6m3-6v6m3-6v6M4 4l.6 9h6.8L12 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    </div>
    {editing && <PenaltyEditDialog penalty={penalty} athlete={athlete} timing={timing} busy={busy} penaltyActions={penaltyActions} onClose={() => setEditing(false)} />}
  </> : null;
  const deduction = <strong aria-label={penalty.deduction == null ? tr("noDeduction") : undefined}>{penalty.deduction != null ? tr("deductionPoints", { count: penalty.deduction }) : "—"}</strong>;
  if (layout === "log") return <tr className={`bc-penalty-${penalty.color}`}>
    <td><span className="bc-card-icon" aria-label={label} /></td>
    <td><strong>{athleteName}</strong></td>
    <td>{label}{staff && penalty.reason && <small className="bc-log-note">{penalty.reason}</small>}</td>
    <td>{deduction}</td>
    <td><ActionTime startedAt={timing?.startedAt} occurredAt={penalty.issued_at} /></td>
    {actions && <td>{actions}</td>}
  </tr>;
  return <div className={`bc-penalty-card bc-penalty-${penalty.color}`}>
    <div className="bc-penalty-label">
      <span className="bc-card-icon" aria-hidden="true" />
      <span><strong>{label}</strong>
        <small>{penalty.deduction != null ? tr("deductionPoints", { count: penalty.deduction }) : tr("noDeduction")}</small>
        <small>{tr("time")}: <ActionTime startedAt={timing?.startedAt} occurredAt={penalty.issued_at} /></small>
        {staff && penalty.reason && <small>{penalty.reason}</small>}
      </span>
    </div>
    {actions}
  </div>;
}

function PenaltyIssuePanel({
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
      <PenaltyChoiceButtons athlete={athlete} busy={busy} onChoose={issue} />
    </div>
  );
}

function PenaltyChoiceButtons({ athlete, busy, onChoose }: {
  athlete: string; busy: boolean; onChoose: (color: PenaltyColor, deduction: number | null) => void;
}) {
  return <div className="bc-penalty-choices">
    {(["white", "black", "yellow", "red"] as const).map(color => <PenaltyCardControl key={color} color={color} athlete={athlete} disabled={busy} onChange={amount => onChoose(color, amount)} />)}
  </div>;
}
