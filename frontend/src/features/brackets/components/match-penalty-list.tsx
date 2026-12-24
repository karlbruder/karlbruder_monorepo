import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Match, Penalty, PenaltyColor, Phase } from "@/features/brackets/api/competition";
import { matchPenalties, yellowDeduction, redDeductionForMatch } from "@/features/brackets/utils/penalty-effects";

type PenaltyChange =
  | { action: "create"; body: { competitor_id: number; color: PenaltyColor; deduction?: number | null; match_id?: number | null; phase?: Phase | null; context?: string | null } }
  | { action: "update"; penaltyId: number; body: { competitor_id: number; color: PenaltyColor; deduction?: number | null; match_id?: number | null; phase?: Phase | null; context?: string | null } }
  | { action: "delete"; penaltyId: number };

const MATCH_COLORS: PenaltyColor[] = ["warning", "yellow", "red", "black"];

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
                <PenaltyForm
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
  const needsDeduction = color === "yellow" || color === "red";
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
                deduction: needsDeduction ? deduction : null,
                context: context.trim() || null,
              },
            }).then(() => setEditing(false));
          }}
        >
          <label>
            {tr("penaltyColorForAthlete", { athlete })}
            <select value={color} disabled={busy} onChange={event => setColor(event.target.value as PenaltyColor)}>
              {MATCH_COLORS.map(option => <option key={option} value={option}>{colorLabel(option, tr)}</option>)}
            </select>
          </label>
          {needsDeduction && (
            <label>
              {tr("penaltyDeductionForAthlete", { athlete })}
              <select value={deduction} disabled={busy} onChange={event => setDeduction(Number(event.target.value))}>
                {[1, 2, 3].map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
          )}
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

function PenaltyForm({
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
  const [color, setColor] = useState<PenaltyColor>("yellow");
  const [deduction, setDeduction] = useState(1);
  const [context, setContext] = useState("");
  const needsDeduction = color === "yellow" || color === "red";
  return (
    <form
      className="bc-penalty-form"
      onSubmit={event => {
        event.preventDefault();
        if (busy) return;
        void mutatePenalty({
          action: "create",
          body: {
            competitor_id: athleteId,
            match_id: matchId,
            color,
            deduction: needsDeduction ? deduction : null,
            context: context.trim() || null,
          },
        }).then(() => {
          setContext("");
          setDeduction(1);
        });
      }}
    >
      <label>
        {tr("penaltyColorForAthlete", { athlete })}
        <select value={color} disabled={busy} onChange={event => setColor(event.target.value as PenaltyColor)}>
          {MATCH_COLORS.map(option => <option key={option} value={option}>{colorLabel(option, tr)}</option>)}
        </select>
      </label>
      {needsDeduction && (
        <label>
          {tr("penaltyDeductionForAthlete", { athlete })}
          <select value={deduction} disabled={busy} onChange={event => setDeduction(Number(event.target.value))}>
            {[1, 2, 3].map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
      )}
      <label>
        {tr("privatePenaltyContextForAthlete", { athlete })}
        <input value={context} disabled={busy} maxLength={2000} onChange={event => setContext(event.target.value)} />
      </label>
      <button type="submit" disabled={busy}>{tr("addPenaltyForAthlete", { athlete })}</button>
    </form>
  );
}

export type { PenaltyChange };
