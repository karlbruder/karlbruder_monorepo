import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Match, MatchExchange, Penalty } from "@/features/brackets/api/schemas";
import { MatchActionLog, type MatchLogEntry } from "@/features/brackets/components/match-action-log";
import { matchPenalties } from "@/features/brackets/utils/penalty-effects";
import { ExchangeEditDialog } from "@/features/brackets/staff/components/exchange-edit-dialog";
import { PenaltyEditDialog } from "@/features/brackets/staff/components/penalty-edit-dialog";
import type { PenaltyActions } from "@/features/brackets/staff/types/penalty-actions";

/** The match log with the staff edit and remove controls. */
export function StaffMatchActionLog({ match, exchanges, names, penalties, editable, busy, pointsFor, onUpdate, onRemove, penaltyActions }: {
  match: Match;
  exchanges: MatchExchange[];
  names: Record<string, string>;
  penalties: Penalty[];
  editable: boolean;
  busy: boolean;
  pointsFor: (exchange: MatchExchange) => number;
  onUpdate: (index: number, exchange: MatchExchange) => void;
  onRemove: (index: number) => void;
  penaltyActions?: PenaltyActions;
}) {
  const { t } = useTranslation("bracket");
  const [editing, setEditing] = useState<MatchLogEntry | null>(null);
  const colorLabel = (penalty: Penalty) => t(penalty.color === "white" ? "white" : penalty.color === "yellow" ? "yellow" : penalty.color === "red" ? "red" : "black");
  const editingPenalty = editing?.type === "penalty" ? matchPenalties(penalties, match.id).find(penalty => penalty.id === editing.penalty.id) : undefined;
  const editingExchange = editing?.type === "exchange" ? exchanges[editing.index] : undefined;
  return <MatchActionLog match={match} exchanges={exchanges} names={names} penalties={penalties} pointsFor={pointsFor}
    renderCardNote={penalty => penalty.reason && <small className="bc-log-note">{penalty.reason}</small>}
    renderEntryActions={(entry, { side, name }) => {
      const editableEntry = entry.type === "exchange" ? editable : !!penaltyActions && !match.confirmed;
      const removeLabel = entry.type === "exchange" ? t("removeExchangeAria", { number: entry.index + 1 }) : t("deletePenalty");
      const editLabel = entry.type === "exchange" ? t("editExchangeTitle", { number: entry.index + 1 }) : t("editPenalty");
      return <div className="bc-actions">
        <button type="button" className="bc-icon-button" disabled={busy || !editableEntry} aria-label={editLabel} onClick={() => setEditing(entry)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.5 2.5 13.5 4.5 6 12H4v-2zM10.2 3.8l2 2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button type="button" className="bc-icon-button" disabled={busy || !editableEntry} aria-label={removeLabel} onClick={() => {
          if (entry.type === "exchange") { onRemove(entry.index); return; }
          const athlete = `${name} (${t("athlete")} ${side.toUpperCase()})`;
          if (!window.confirm(t("confirmDeletePenalty", { color: colorLabel(entry.penalty), athlete }))) return;
          void penaltyActions?.remove(entry.penalty.id).catch(() => {});
        }}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h10M6 4V3h4v1m-5 2v6m3-6v6m3-6v6M4 4l.6 9h6.8L12 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>;
    }}>
    {editing?.type === "exchange" && editingExchange && editable && <ExchangeEditDialog key={`exchange-${editing.index}`} exchange={editingExchange} number={editing.index + 1} names={{ a: names[match.a], b: names[match.b] }} startedAt={match.started_at} busy={busy} pointsFor={pointsFor} onApply={exchange => onUpdate(editing.index, exchange)} onClose={() => setEditing(null)} />}
    {editingPenalty && penaltyActions && <PenaltyEditDialog key={`penalty-${editingPenalty.id}`} penalty={editingPenalty} athlete={`${names[editingPenalty.competitor_id]} (${t("athlete")} ${editingPenalty.competitor_id === match.a ? "A" : "B"})`} timing={{ startedAt: match.started_at ?? null, locked: match.confirmed }} busy={busy} penaltyActions={penaltyActions} onClose={() => setEditing(null)} />}
  </MatchActionLog>;
}
