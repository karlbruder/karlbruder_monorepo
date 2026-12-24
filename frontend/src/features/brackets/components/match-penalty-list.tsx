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
  part = "all",
}: {
  match: Match;
  names: Record<string, string>;
  penalties: Penalty[];
  staff: boolean;
  busy: boolean;
  mutatePenalty?: (change: PenaltyChange) => Promise<unknown>;
  part?: "all" | "issue" | "log";
}) {
  const { t: tr } = useTranslation("competition");
  const current = matchPenalties(penalties, match.id);
  const showIssue = part !== "log" && staff && !!mutatePenalty;
  const showLog = part !== "issue";
  const heading = part === "issue" ? tr("issueCardsHeading") : part === "log" ? tr("recordedCardsHeading") : tr("penaltiesHeading");
  const headingId = part === "issue" ? "bc-penalty-issue-title" : part === "log" ? "bc-penalty-log-title" : "bc-penalties-title";
  if (part === "issue" && !showIssue) return null;
  return (
    <section className={`bc-penalties bc-penalties-${part}`} aria-labelledby={headingId}>
      <h3 id={headingId}>{heading}</h3>
      {part !== "log" && <p className="bc-muted bc-penalty-help">{tr("penaltyListHelp")}</p>}
      {showLog && part === "log" ? (
        <div className="bc-penalty-log">
          {!current.length && <p className="bc-muted">{tr("noPenaltiesRecorded")}</p>}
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
                busy={busy}
                mutatePenalty={mutatePenalty}
                layout="log"
              />
            );
          })}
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
                    busy={busy}
                    mutatePenalty={mutatePenalty}
                  />
                ))}
                {showIssue && mutatePenalty && (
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
  mutatePenalty,
  layout = "card",
}: {
  penalty: Penalty;
  athlete: string;
  athleteName?: string;
  staff: boolean;
  busy: boolean;
  mutatePenalty?: (change: PenaltyChange) => Promise<unknown>;
  layout?: "card" | "log";
}) {
  const { t: tr } = useTranslation("competition");
  const [editing, setEditing] = useState(false);
  const canEditDeduction = needsDeduction(penalty.color);
  const rowClass = layout === "log" ? `bc-log-row bc-penalty-log-row bc-penalty-${penalty.color}` : `bc-penalty-card bc-penalty-${penalty.color}`;
  const saveDeduction = (deduction: number) => {
    if (!mutatePenalty || busy) return;
    if (deduction === penalty.deduction) {
      setEditing(false);
      return;
    }
    void mutatePenalty({
      action: "update",
      penaltyId: penalty.id,
      body: {
        competitor_id: penalty.competitor_id,
        match_id: penalty.match_id,
        color: penalty.color,
        deduction,
        context: penalty.context ?? null,
      },
    }).then(() => setEditing(false)).catch(() => {});
  };
  return (
    <div className={rowClass}>
      {layout === "log" ? (
        <>
          <span className="bc-card-icon" aria-hidden="true" />
          <span className="bc-log-side">{athleteName}</span>
          <span>
            {tr("card")} {colorLabel(penalty.color, tr)}
            {staff && penalty.context && <small>{penalty.context}</small>}
          </span>
          {editing && canEditDeduction ? (
            <div className="bc-penalty-deduction-edit" role="group" aria-label={tr("penaltyDeductionForAthlete", { athlete })}>
              {DEDUCTIONS.map(deduction => (
                <button
                  key={deduction}
                  type="button"
                  className={`bc-penalty-choice bc-penalty-choice-${penalty.color}`}
                  disabled={busy}
                  aria-pressed={penalty.deduction === deduction}
                  aria-label={tr(penalty.color === "yellow" ? "issueYellowForAthlete" : "issueRedForAthlete", { athlete, deduction })}
                  onClick={() => saveDeduction(deduction)}
                >
                  {tr("deductionPoints", { count: deduction })}
                </button>
              ))}
            </div>
          ) : (
            <strong aria-label={penalty.deduction == null ? tr("noDeduction") : undefined}>{penalty.deduction != null ? tr("deductionPoints", { count: penalty.deduction }) : "—"}</strong>
          )}
        </>
      ) : (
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
      )}
      {staff && mutatePenalty && (
        <div className="bc-actions">
          {canEditDeduction && (
            <button type="button" className={layout === "log" ? "bc-icon-button" : undefined} disabled={busy} aria-label={editing ? tr("cancelPenaltyEdit") : tr("editPenalty")} onClick={() => setEditing(current => !current)}>
              {layout === "log" ? (editing ? "×" : <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.5 2.5 13.5 4.5 6 12H4v-2zM10.2 3.8l2 2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>) : (editing ? tr("cancelPenaltyEdit") : tr("editPenalty"))}
            </button>
          )}
          <button
            type="button"
            className={layout === "log" ? "bc-icon-button" : undefined}
            disabled={busy}
            aria-label={tr("deletePenalty")}
            onClick={() => {
              if (!window.confirm(tr("confirmDeletePenalty", { color: colorLabel(penalty.color, tr), athlete }))) return;
              void mutatePenalty({ action: "delete", penaltyId: penalty.id });
            }}
          >
            {layout === "log" ? <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h10M6 4V3h4v1m-5 2v6m3-6v6m3-6v6M4 4l.6 9h6.8L12 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg> : tr("deletePenalty")}
          </button>
        </div>
      )}
      {staff && mutatePenalty && editing && canEditDeduction && layout !== "log" && (
        <div className="bc-penalty-deduction-edit" role="group" aria-label={tr("penaltyDeductionForAthlete", { athlete })}>
          {DEDUCTIONS.map(deduction => (
            <button
              key={deduction}
              type="button"
              className={`bc-penalty-choice bc-penalty-choice-${penalty.color}`}
              disabled={busy}
              aria-pressed={penalty.deduction === deduction}
              aria-label={tr(penalty.color === "yellow" ? "issueYellowForAthlete" : "issueRedForAthlete", { athlete, deduction })}
              onClick={() => saveDeduction(deduction)}
            >
              {tr("deductionPoints", { count: deduction })}
            </button>
          ))}
        </div>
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
