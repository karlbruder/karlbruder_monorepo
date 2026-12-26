import { PenaltyCardControl } from "@/features/brackets/components/penalty-card-control";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { EditDialog } from "@/components/edit-dialog";
import type { Penalty, Phase } from "@/features/brackets/api/bracket";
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
  const { t: tr } = useTranslation("bracket");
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
      {hasDeduction && <>
        <PenaltyCardControl color={penalty.color === "yellow" ? "yellow" : "red"} value={deduction} athlete={athlete} disabled={busy || locked} onChange={amount => { if (amount != null) setDeduction(amount); }} />

      </>}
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
      <button type="submit" className="bc-penalty-save" disabled={busy || locked}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="M4 3h13l4 4v14H3V3h1Zm3 0v6h10V3M7 21v-8h10v8M14 3v4" /></svg>
        {tr(busy ? "savingPenalty" : "savePenalty")}
      </button>
    </form>
  </EditDialog>;
}
