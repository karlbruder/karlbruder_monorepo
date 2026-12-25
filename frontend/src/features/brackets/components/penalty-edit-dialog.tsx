import { useState } from "react";
import { useTranslation } from "react-i18next";
import { EditDialog } from "@/components/edit-dialog";
import type { Penalty, Phase } from "@/features/brackets/api/competition";
import type { PenaltyChange } from "@/features/brackets/components/match-penalty-list";
import { OffsetTimeInput } from "@/features/brackets/components/offset-time-input";

export type PenaltyTiming = { startedAt: string | null; locked: boolean };

const pad = (value: number) => String(value).padStart(2, "0");

function toLocalInputValue(instant: string | null): string {
  const date = instant ? new Date(instant) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function PenaltyEditDialog({ penalty, athlete, phase, timing, busy, onClose, mutatePenalty }: {
  penalty: Penalty; athlete: string; phase?: Phase | null; timing?: PenaltyTiming; busy: boolean;
  onClose: () => void; mutatePenalty: (change: PenaltyChange) => Promise<unknown>;
}) {
  const { t: tr } = useTranslation("competition");
  const [deduction, setDeduction] = useState(penalty.deduction ?? 1);
  const [reason, setReason] = useState(penalty.reason ?? "");
  const [occurredAt, setOccurredAt] = useState(penalty.issued_at ?? null);
  const [timeChanged, setTimeChanged] = useState(false);
  const hasDeduction = penalty.color === "yellow" || penalty.color === "red";
  const locked = timing?.locked ?? false;
  const outside = penalty.match_id == null;
  return <EditDialog title={tr("editPenalty")} closeLabel={tr("cancelPenaltyEdit")} busy={busy} onClose={onClose}>
    <form className="bc-fields bc-penalty-edit" onSubmit={event => {
      event.preventDefault();
      void mutatePenalty({ action: "update", penaltyId: penalty.id, body: {
        competitor_id: penalty.competitor_id, match_id: penalty.match_id, phase: phase ?? null,
        color: penalty.color, deduction: hasDeduction ? deduction : null, reason: reason.trim() || null,
        ...(timeChanged ? { issued_at: occurredAt } : {}),
      } }).then(onClose).catch(() => {});
    }}>
      <p>{athlete}</p>
      {hasDeduction && <label>{tr("penaltyDeduction")}
        <input type="number" min={-3} max={-1} step={1} value={-deduction} disabled={busy || locked}
          onChange={event => { const value = Number(event.target.value); if (value >= -3 && value <= -1) setDeduction(-value); }} />
      </label>}
      {timing && <>
        <OffsetTimeInput
          label={tr("cardTimeAria", { athlete })}
          startedAt={timing.startedAt}
          occurredAt={occurredAt}
          disabled={busy || locked}
          onChange={value => {
            if (value === null) return;
            setTimeChanged(true);
            setOccurredAt(value);
          }}
        />
      </>}
      {outside && <label>{tr("time")}
        <input type="datetime-local" step={1} value={toLocalInputValue(occurredAt)} disabled={busy}
          onChange={event => {
            const instant = new Date(event.target.value);
            if (!event.target.value || Number.isNaN(instant.getTime())) return;
            setTimeChanged(true);
            setOccurredAt(instant.toISOString());
          }} />
      </label>}
      {locked && <p className="bc-muted">{tr("penaltyLockedHelp")}</p>}
      <label>{tr("privatePenaltyReason")}
        <textarea value={reason} disabled={busy || locked} maxLength={2000} onChange={event => setReason(event.target.value)} />
      </label>
      <button type="submit" disabled={busy || locked}>{tr("savePenalty")}</button>
    </form>
  </EditDialog>;
}
