import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Competition, Penalty, PenaltyColor, Phase } from "@/features/brackets/api/competition";
import { phaseKindForId } from "@/features/brackets/utils/penalty-effects";
import { phaseLabel } from "@/features/brackets/utils/competition-view";
import type { PenaltyChange } from "@/features/brackets/components/match-penalty-list";
import { PenaltyEditDialog } from "@/features/brackets/components/penalty-edit-dialog";
import { ActionTime } from "@/features/brackets/components/action-time";

const PHASES: Phase[] = ["qualification", "qualification_ties", "finals", "final_ties", "tag_ties"];

export function OutsideMatchPenalties({
  data,
  busy,
  mutatePenalty,
}: {
  data: Competition;
  busy: boolean;
  mutatePenalty: (change: PenaltyChange) => Promise<unknown>;
}) {
  const { t: tr } = useTranslation("competition");
  const { state } = data;
  const names = Object.fromEntries(state.participants.map(person => [person.id, person.name]));
  const outside = (state.penalties ?? []).filter(penalty => penalty.match_id == null);
  const [chosenId, setCompetitorId] = useState<number | null>(null);
  // The roster can fill after the form mounts.
  const competitorId = state.participants.some(person => person.id === chosenId) ? chosenId! : state.participants[0]?.id ?? 0;
  const [color, setColor] = useState<Extract<PenaltyColor, "red" | "black">>("red");
  const [phase, setPhase] = useState<Phase>("qualification");
  const [deduction, setDeduction] = useState(1);
  return (
    <section className="bc-panel">
      <h3>{tr("outsideMatchPenalties")}</h3>
      <p className="bc-muted">{tr("outsideMatchPenaltyHelp")}</p>
      {!outside.length && <p className="bc-empty">{tr("noOutsideMatchPenalties")}</p>}
      {outside.map(penalty => (
        <OutsidePenaltyRow
          key={penalty.id}
          penalty={penalty}
          name={names[penalty.competitor_id] ?? tr("athleteLabel")}
          phase={phaseKindForId(state.phase_ids, penalty.phase_id)}
          busy={busy}
          mutatePenalty={mutatePenalty}
        />
      ))}
      {!!state.participants.length && (
        <form
          className="bc-fields"
          onSubmit={event => {
            event.preventDefault();
            if (busy || !competitorId) return;
            const occurredAt = new Date().toISOString();
            if (!window.confirm(tr(color === "red" ? "confirmRedCard" : "confirmBlackCard", { athlete: names[competitorId] }))) return;
            void mutatePenalty({
              action: "create",
              body: {
                competitor_id: competitorId,
                color,
                deduction: color === "red" ? deduction : null,
                phase: color === "red" ? phase : null,
                context: null,
                occurred_at: occurredAt,
              },
            }).catch(() => {});
          }}
        >
          <label>
            {tr("athleteLabel")}
            <select value={competitorId} disabled={busy} onChange={event => setCompetitorId(Number(event.target.value))}>
              {state.participants.map(person => (
                <option key={person.id} value={person.id}>{person.name}</option>
              ))}
            </select>
          </label>
          <label>
            {tr("penaltyColor")}
            <select
              value={color}
              disabled={busy}
              onChange={event => setColor(event.target.value as "red" | "black")}
            >
              <option value="red">{tr("red")}</option>
              <option value="black">{tr("black")}</option>
            </select>
          </label>
          {color === "red" && (
            <>
              <label>
                {tr("penaltyPhase")}
                <select value={phase} disabled={busy} onChange={event => setPhase(event.target.value as Phase)}>
                  {PHASES.map(option => <option key={option} value={option}>{tr(phaseLabel(option))}</option>)}
                </select>
              </label>
              <label>
                {tr("penaltyDeduction")}
                <select value={deduction} disabled={busy} onChange={event => setDeduction(Number(event.target.value))}>
                  {[1, 2, 3].map(value => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
            </>
          )}
          <button type="submit" disabled={busy}>{tr("addOutsideMatchPenalty")}</button>
        </form>
      )}
    </section>
  );
}

function OutsidePenaltyRow({
  penalty,
  name,
  phase,
  busy,
  mutatePenalty,
}: {
  penalty: Penalty;
  name: string;
  phase: Phase | null;
  busy: boolean;
  mutatePenalty: (change: PenaltyChange) => Promise<unknown>;
}) {
  const { t: tr } = useTranslation("competition");
  const [editing, setEditing] = useState(false);
  return (
    <div className={`bc-penalty-card bc-penalty-${penalty.color}`}>
      <div className="bc-penalty-label">
        <span className="bc-card-icon" aria-hidden="true" />
        <span>
          <strong>{name} · {tr("card")} {penalty.color === "black" ? tr("black") : tr("red")}</strong>
          <small>
            {penalty.color === "black"
              ? tr("disqualifiedFromDiscipline")
              : tr("outsideRedSummary", {
                  phase: phase ? tr(phaseLabel(phase)) : tr("qualificationLabel"),
                  count: penalty.deduction ?? 0,
                })}
          </small>
          <small>{tr("time")}: <ActionTime occurredAt={penalty.occurred_at} /></small>
          {penalty.context && <small>{penalty.context}</small>}
        </span>
      </div>
      <button type="button" disabled={busy} onClick={() => setEditing(true)}>{tr("editPenalty")}</button>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (!window.confirm(tr("confirmDeletePenalty", { color: penalty.color === "black" ? tr("black") : tr("red"), athlete: name }))) return;
          void mutatePenalty({ action: "delete", penaltyId: penalty.id });
        }}
      >
        {tr("deletePenalty")}
      </button>
      {editing && <PenaltyEditDialog penalty={penalty} athlete={name} phase={phase} busy={busy} mutatePenalty={mutatePenalty} onClose={() => setEditing(false)} />}
    </div>
  );
}
