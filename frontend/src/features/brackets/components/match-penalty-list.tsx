import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Match, Penalty, PenaltyColor, Phase } from "@/features/brackets/api/competition";
import { matchPenalties, yellowDeduction, redDeductionForMatch } from "@/features/brackets/utils/penalty-effects";

type PenaltyChange =
  | { action: "create"; body: { competitor_id: number; color: PenaltyColor; deduction?: number | null; match_id?: number | null; phase?: Phase | null; context?: string | null } }
  | { action: "update"; penaltyId: number; body: { competitor_id: number; color: PenaltyColor; deduction?: number | null; match_id?: number | null; phase?: Phase | null; context?: string | null } }
  | { action: "delete"; penaltyId: number };

const DEDUCTIONS = [1, 2, 3] as const;

function colorLabel(color: PenaltyColor, tr: (key: string) => string) {
  if (color === "warning") return tr("warning");
  if (color === "yellow") return tr("yellow");
  if (color === "red") return tr("red");
  return tr("black");
}

function needsDeduction(color: PenaltyColor) {
  return color === "yellow" || color === "red";
}

export function MatchPenaltyList({
  match,
  names,
  penalties,
  staff,
  busy,
  mutatePenalty,
}: {
  match: Match;
  names: Record<string, string>;
  penalties: Penalty[];
  staff: boolean;
  busy: boolean;
  mutatePenalty?: (change: PenaltyChange) => Promise<unknown>;
}) {
  const { t: tr } = useTranslation("competition");
  const current = matchPenalties(penalties, match.id);
  return (
    <section className="bc-penalties" aria-labelledby="bc-penalties-title">
      <h3 id="bc-penalties-title">{tr("penaltiesHeading")}</h3>
      <p className="bc-muted bc-penalty-help">{tr("penaltyListHelp")}</p>
      <div className="bc-penalty-athletes">
        {(["a", "b"] as const).map(side => {
          const athleteId = match[side];
          const athlete = `${names[athleteId]} (${tr("athlete")} ${side.toUpperCase()})`;
          const athletePenalties = current.filter(penalty => penalty.competitor_id === athleteId);
          return (
            <section className="bc-penalty-athlete" key={side} aria-label={`${tr("penalties")} ${athlete}`}>
              <strong>{names[athleteId]} <small>· {tr("athleteLabel")} {side.toUpperCase()}</small></strong>
              <p className="bc-muted">
                {tr("matchCardTotals", {
                  yellow: athletePenalties.filter(penalty => penalty.color === "yellow").length,
                  yellowDeduction: yellowDeduction(penalties, match.id, athleteId),
                  red: athletePenalties.filter(penalty => penalty.color === "red").length,
                  redDeduction: redDeductionForMatch(penalties, match.id, athleteId),
                })}
              </p>
              {!athletePenalties.length && <p className="bc-empty">{tr("noPenaltiesRecorded")}</p>}
              {athletePenalties.map(penalty => (
                <PenaltyRow
                  key={penalty.id}
                  penalty={penalty}
                  athlete={athlete}
                  staff={staff}
                  busy={busy}
                  mutatePenalty={mutatePenalty}
                />
              ))}
              {staff && mutatePenalty && (
                <PenaltyIssuePanel
                  athleteId={athleteId}
                  matchId={match.id}
                  athlete={athlete}
                  busy={busy}
                  mutatePenalty={mutatePenalty}
                />
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}

function PenaltyRow({
  penalty,
  athlete,
  staff,
  busy,
  mutatePenalty,
}: {
  penalty: Penalty;
  athlete: string;
  staff: boolean;
  busy: boolean;
  mutatePenalty?: (change: PenaltyChange) => Promise<unknown>;
}) {
  const { t: tr } = useTranslation("competition");
  const [editing, setEditing] = useState(false);
  const [color, setColor] = useState<PenaltyColor>(penalty.color);
  const [deduction, setDeduction] = useState(penalty.deduction ?? 1);
  const [context, setContext] = useState(penalty.context ?? "");
  return (
    <div className={`bc-penalty-card bc-penalty-${penalty.color}`}>
      <div className="bc-penalty-label">
        <span className="bc-card-icon" aria-hidden="true" />
        <span>
          <strong>{tr("card")} {colorLabel(penalty.color, tr)}</strong>
          <small>
            {penalty.deduction != null ? tr("deductionPoints", { count: penalty.deduction }) : tr("noDeduction")}
          </small>
          {staff && penalty.context && <small>{penalty.context}</small>}
        </span>
      </div>
      {staff && mutatePenalty && !editing && (
        <div className="bc-actions">
          <button type="button" disabled={busy} onClick={() => setEditing(true)}>{tr("editPenalty")}</button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!window.confirm(tr("confirmDeletePenalty", { color: colorLabel(penalty.color, tr), athlete }))) return;
              void mutatePenalty({ action: "delete", penaltyId: penalty.id });
            }}
          >
            {tr("deletePenalty")}
          </button>
        </div>
      )}
      {staff && mutatePenalty && editing && (
        <form
          className="bc-penalty-form"
          onSubmit={event => {
            event.preventDefault();
            void mutatePenalty({
              action: "update",
              penaltyId: penalty.id,
              body: {
                competitor_id: penalty.competitor_id,
                match_id: penalty.match_id,
                color,
                deduction: needsDeduction(color) ? deduction : null,
                context: context.trim() || null,
              },
            }).then(() => setEditing(false));
          }}
        >
          <PenaltyChoiceButtons
            athlete={athlete}
            busy={busy}
            selectedColor={color}
            selectedDeduction={needsDeduction(color) ? deduction : null}
            onChoose={(nextColor, nextDeduction) => {
              setColor(nextColor);
              if (nextDeduction != null) setDeduction(nextDeduction);
            }}
          />
          <label>
            {tr("privatePenaltyContextForAthlete", { athlete })}
            <input value={context} disabled={busy} maxLength={2000} onChange={event => setContext(event.target.value)} />
          </label>
          <div className="bc-actions">
            <button type="submit" disabled={busy}>{tr("savePenalty")}</button>
            <button type="button" disabled={busy} onClick={() => setEditing(false)}>{tr("cancelPenaltyEdit")}</button>
          </div>
        </form>
      )}
    </div>
  );
}

function PenaltyIssuePanel({
  athleteId,
  matchId,
  athlete,
  busy,
  mutatePenalty,
}: {
  athleteId: number;
  matchId: number;
  athlete: string;
  busy: boolean;
  mutatePenalty: (change: PenaltyChange) => Promise<unknown>;
}) {
  const { t: tr } = useTranslation("competition");
  const [context, setContext] = useState("");
  const issue = (color: PenaltyColor, deduction: number | null) => {
    if (busy) return;
    void mutatePenalty({
      action: "create",
      body: {
        competitor_id: athleteId,
        match_id: matchId,
        color,
        deduction,
        context: context.trim() || null,
      },
    }).then(() => setContext(""));
  };
  return (
    <div className="bc-penalty-issue">
      <PenaltyChoiceButtons athlete={athlete} busy={busy} onChoose={issue} />
      <details className="bc-penalty-note">
        <summary>{tr("optionalPrivateNoteForAthlete", { athlete })}</summary>
        <label>
          {tr("privatePenaltyContextForAthlete", { athlete })}
          <input value={context} disabled={busy} maxLength={2000} onChange={event => setContext(event.target.value)} />
        </label>
      </details>
    </div>
  );
}

function PenaltyChoiceButtons({
  athlete,
  busy,
  selectedColor,
  selectedDeduction,
  onChoose,
}: {
  athlete: string;
  busy: boolean;
  selectedColor?: PenaltyColor;
  selectedDeduction?: number | null;
  onChoose: (color: PenaltyColor, deduction: number | null) => void;
}) {
  const { t: tr } = useTranslation("competition");
  return (
    <div className="bc-penalty-choices">
      <div className="bc-penalty-choice-row">
        <button
          type="button"
          className="bc-penalty-choice bc-penalty-choice-warning"
          disabled={busy}
          aria-pressed={selectedColor === "warning"}
          aria-label={tr("issueWarningForAthlete", { athlete })}
          onClick={() => onChoose("warning", null)}
        >
          {tr("warningCard")}
        </button>
        <button
          type="button"
          className="bc-penalty-choice bc-penalty-choice-black"
          disabled={busy}
          aria-pressed={selectedColor === "black"}
          aria-label={tr("issueBlackForAthlete", { athlete })}
          onClick={() => onChoose("black", null)}
        >
          {tr("blackCard")}
        </button>
      </div>
      {(["yellow", "red"] as const).map(color => (
        <div className="bc-penalty-choice-row" key={color}>
          {DEDUCTIONS.map(deduction => (
            <button
              key={deduction}
              type="button"
              className={`bc-penalty-choice bc-penalty-choice-${color}`}
              disabled={busy}
              aria-pressed={selectedColor === color && selectedDeduction === deduction}
              aria-label={tr(color === "yellow" ? "issueYellowForAthlete" : "issueRedForAthlete", { athlete, deduction })}
              onClick={() => onChoose(color, deduction)}
            >
              {tr(color === "yellow" ? "yellowCardDeduction" : "redCardDeduction", { deduction })}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export type { PenaltyChange };
