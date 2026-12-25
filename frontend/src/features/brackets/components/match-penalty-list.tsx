import { useState } from "react";
import { PenaltyEditDialog } from "@/features/brackets/components/penalty-edit-dialog";
import { useTranslation } from "react-i18next";
import type { Match, Penalty, PenaltyColor, Phase } from "@/features/brackets/api/competition";
import { matchPenalties, yellowDeduction, redDeductionForMatch } from "@/features/brackets/utils/penalty-effects";
import { ActionTime } from "@/features/brackets/components/action-time";
import type { PenaltyTiming } from "@/features/brackets/components/penalty-edit-dialog";

type PenaltyBody = { competitor_id: number; color: PenaltyColor; deduction?: number | null; match_id?: number | null; phase?: Phase | null; context?: string | null; occurred_at?: string | null };

type PenaltyChange =
  | { action: "create"; body: PenaltyBody }
  | { action: "update"; penaltyId: number; body: PenaltyBody }
  | { action: "delete"; penaltyId: number };

function colorLabel(color: PenaltyColor, tr: (key: string) => string) {
  if (color === "warning") return tr("warning");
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
  const frozen = busy || match.confirmed;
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
                busy={frozen}
                mutatePenalty={mutatePenalty}
                timing={{ startedAt: match.started_at ?? null, locked: match.confirmed }}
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
                    busy={frozen}
                    mutatePenalty={mutatePenalty}
                    timing={{ startedAt: match.started_at ?? null, locked: match.confirmed }}
                  />
                ))}
                {showIssue && mutatePenalty && (
                  <PenaltyIssuePanel
                    athleteId={athleteId}
                    matchId={match.id}
                    athlete={athlete}
                    busy={frozen}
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
  timing,
  layout = "card",
}: {
  penalty: Penalty;
  athlete: string;
  athleteName?: string;
  staff: boolean;
  busy: boolean;
  mutatePenalty?: (change: PenaltyChange) => Promise<unknown>;
  timing?: PenaltyTiming;
  layout?: "card" | "log";
}) {
  const { t: tr } = useTranslation("competition");
  const [editing, setEditing] = useState(false);
  const rowClass = layout === "log" ? `bc-log-row bc-penalty-log-row bc-penalty-${penalty.color}` : `bc-penalty-card bc-penalty-${penalty.color}`;
  return (
    <div className={rowClass}>
      {layout === "log" ? (
        <>
          <span className="bc-card-icon" aria-hidden="true" />
          <span className="bc-log-side">{athleteName}</span>
          <span>
            <span>{tr("card")} {colorLabel(penalty.color, tr)}</span>
            <small>{tr("time")}: <ActionTime startedAt={timing?.startedAt} occurredAt={penalty.occurred_at} /></small>
            {staff && penalty.context && <small>{penalty.context}</small>}
          </span>
          <strong aria-label={penalty.deduction == null ? tr("noDeduction") : undefined}>{penalty.deduction != null ? tr("deductionPoints", { count: penalty.deduction }) : "—"}</strong>
        </>
      ) : (
        <div className="bc-penalty-label">
          <span className="bc-card-icon" aria-hidden="true" />
          <span>
            <strong>{tr("card")} {colorLabel(penalty.color, tr)}</strong>
            <small>
              {penalty.deduction != null ? tr("deductionPoints", { count: penalty.deduction }) : tr("noDeduction")}
            </small>
            <small>{tr("time")}: <ActionTime startedAt={timing?.startedAt} occurredAt={penalty.occurred_at} /></small>
            {staff && penalty.context && <small>{penalty.context}</small>}
          </span>
        </div>
      )}
      {staff && mutatePenalty && (
        <div className="bc-actions">
          <button type="button" className={layout === "log" ? "bc-icon-button" : undefined} disabled={busy} aria-label={tr("editPenalty")} onClick={() => setEditing(true)}>
            {layout === "log" ? <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.5 2.5 13.5 4.5 6 12H4v-2zM10.2 3.8l2 2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg> : tr("editPenalty")}
          </button>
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
      {staff && mutatePenalty && editing && <PenaltyEditDialog penalty={penalty} athlete={athlete} timing={timing} busy={busy} mutatePenalty={mutatePenalty} onClose={() => setEditing(false)} />}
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
  const issue = (color: PenaltyColor, deduction: number | null) => {
    if (busy) return;
    const occurredAt = new Date().toISOString();
    void mutatePenalty({
      action: "create",
      body: {
        competitor_id: athleteId,
        match_id: matchId,
        color,
        deduction,
        context: null,
        occurred_at: occurredAt,
      },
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
  const { t: tr } = useTranslation("competition");
  const [yellow, setYellow] = useState(1);
  const [red, setRed] = useState(1);
  return <div className="bc-penalty-choices">
    <div className="bc-penalty-choice-row">
      <button type="button" className="bc-penalty-choice bc-penalty-choice-warning" disabled={busy} aria-label={tr("issueWarningForAthlete", { athlete })} onClick={() => onChoose("warning", null)}><span className="bc-warning-icon" aria-hidden="true">⚠</span> {tr("warningCard")}</button>
      <button type="button" className="bc-penalty-choice bc-penalty-choice-black" disabled={busy} title={tr("blackCard")} aria-label={tr("issueBlackForAthlete", { athlete })} onClick={() => onChoose("black", null)} />
    </div>
    <div className="bc-card-issue-pair">
      {([ ["yellow", yellow, setYellow], ["red", red, setRed] ] as const).map(([color, value, setValue]) => <div className="bc-card-issue-row" key={color}>
        <button type="button" className={`bc-penalty-choice bc-penalty-choice-${color}`} disabled={busy} title={colorLabel(color, tr)} aria-label={tr(color === "yellow" ? "issueYellowForAthlete" : "issueRedForAthlete", { athlete, deduction: value })} onClick={() => onChoose(color, value)} />
        <input aria-label={tr("penaltyDeductionForAthlete", { athlete: `${colorLabel(color, tr)} · ${athlete}` })} type="number" min={-3} max={-1} step={1} value={-value} disabled={busy} onChange={event => { const next = Number(event.target.value); if (next >= -3 && next <= -1) setValue(-next); }} />
      </div>)}
    </div>
  </div>;
}

export type { PenaltyChange };
