import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Match, MatchExchange, Penalty } from "@/features/brackets/api/bracket";
import { ActionTime } from "@/features/brackets/components/action-time";
import { ExchangeEditDialog } from "@/features/brackets/components/exchange-edit-dialog";
import { PenaltyEditDialog } from "@/features/brackets/components/penalty-edit-dialog";
import type { PenaltyChange } from "@/features/brackets/components/match-penalty-list";
import { exchangeKinds } from "@/features/brackets/utils/bracket-view";
import { matchPenalties } from "@/features/brackets/utils/penalty-effects";
import { parseInstant } from "@/features/brackets/utils/exchange-time";

type LogEntry = { type: "exchange"; exchange: MatchExchange; index: number; time?: string | null }
  | { type: "penalty"; penalty: Penalty; time?: string | null };

export function MatchActionLog({ match, exchanges, names, penalties, staff, editable, busy, pointsFor, onUpdate, onRemove, mutatePenalty }: {
  match: Match;
  exchanges: MatchExchange[];
  names: Record<string, string>;
  penalties: Penalty[];
  staff: boolean;
  editable: boolean;
  busy: boolean;
  pointsFor: (exchange: MatchExchange) => number;
  onUpdate: (index: number, exchange: MatchExchange) => void;
  onRemove: (index: number) => void;
  mutatePenalty?: (change: PenaltyChange) => Promise<unknown>;
}) {
  const { t } = useTranslation("bracket");
  const [editing, setEditing] = useState<LogEntry | null>(null);
  const entries: LogEntry[] = [
    ...exchanges.map((exchange, index): LogEntry => ({ type: "exchange", exchange, index, time: exchange.occurred_at })),
    ...matchPenalties(penalties, match.id).map((penalty): LogEntry => ({ type: "penalty", penalty, time: penalty.issued_at })),
  ];
  const timeValue = (entry: LogEntry) => entry.time ? parseInstant(entry.time) : Number.POSITIVE_INFINITY;
  entries.sort((a, b) => timeValue(a) - timeValue(b));
  const colorLabel = (penalty: Penalty) => t(penalty.color === "white" ? "white" : penalty.color === "yellow" ? "yellow" : penalty.color === "red" ? "red" : "black");
  const editingPenalty = editing?.type === "penalty" ? matchPenalties(penalties, match.id).find(penalty => penalty.id === editing.penalty.id) : undefined;
  const editingExchange = editing?.type === "exchange" ? exchanges[editing.index] : undefined;
  return <section className="bc-action-log" aria-label={t("matchActionLog")}>
    <h3>{t("matchActionLog")}</h3>
    <div className="bc-table-wrap bc-action-log-table">
      <table className="bc-history bc-operation-log" aria-label={t("matchActionLog")}>
        <thead><tr>{["logEntry", "athleteLabel", "action", "logPoints", "time", ...(staff ? ["logActions"] : [])].map(key => <th key={key} scope="col">{t(key)}</th>)}</tr></thead>
        <tbody>{entries.map(entry => {
          const exchange = entry.type === "exchange" ? entry.exchange : undefined;
          const penalty = entry.type === "penalty" ? entry.penalty : undefined;
          const side = exchange?.side ?? (penalty?.competitor_id === match.a ? "a" : "b");
          const name = side === "none" ? t("noOne") : names[match[side]];
          const editableEntry = exchange ? editable : !!mutatePenalty && !match.confirmed;
          const removeLabel = entry.type === "exchange" ? t("removeExchangeAria", { number: entry.index + 1 }) : t("deletePenalty");
          const editLabel = entry.type === "exchange" ? t("editExchangeTitle", { number: entry.index + 1 }) : t("editPenalty");
          return <tr key={entry.type === "exchange" ? `exchange-${entry.index}` : `penalty-${entry.penalty.id}`}>
            <td>{entry.type === "exchange" ? t("logExchangeNumber", { number: entry.index + 1 }) : t("logPenalty")}</td>
            <td className={`bc-text-${side}`}>{name}</td>
            <td>{exchange ? t(exchangeKinds[exchange.kind]) : penalty && <><span className={`bc-log-card bc-penalty-${penalty.color}`}><span className="bc-card-icon" aria-hidden="true">{penalty.color === "white" && <span className="bc-warning-icon" aria-hidden="true">⚠</span>}</span>{penalty.color === "white" ? t("whiteCard") : `${t("card")} ${colorLabel(penalty)}`}</span>{staff && penalty.reason && <small className="bc-log-note">{penalty.reason}</small>}</>}</td>
            <td className={exchange ? `bc-text-${side}` : undefined}>{exchange ? `+${pointsFor(exchange)}` : penalty?.deduction != null ? t("deductionPoints", { count: penalty.deduction }) : "—"}</td>
            <td><ActionTime startedAt={match.started_at} occurredAt={entry.time} /></td>
            {staff && <td><div className="bc-actions">
              <button type="button" className="bc-icon-button" disabled={busy || !editableEntry} aria-label={editLabel} onClick={() => setEditing(entry)}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.5 2.5 13.5 4.5 6 12H4v-2zM10.2 3.8l2 2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              <button type="button" className="bc-icon-button" disabled={busy || !editableEntry} aria-label={removeLabel} onClick={() => {
                if (entry.type === "exchange") { onRemove(entry.index); return; }
                const athlete = `${name} (${t("athlete")} ${side.toUpperCase()})`;
                if (!window.confirm(t("confirmDeletePenalty", { color: colorLabel(entry.penalty), athlete }))) return;
                void mutatePenalty?.({ action: "delete", penaltyId: entry.penalty.id }).catch(() => {});
              }}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h10M6 4V3h4v1m-5 2v6m3-6v6m3-6v6M4 4l.6 9h6.8L12 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            </div></td>}
          </tr>;
        })}{!entries.length && <tr><td colSpan={staff ? 6 : 5}>{t("noMatchActions")}</td></tr>}</tbody>
      </table>
    </div>
    {editing?.type === "exchange" && editingExchange && editable && <ExchangeEditDialog key={`exchange-${editing.index}`} exchange={editingExchange} number={editing.index + 1} names={{ a: names[match.a], b: names[match.b] }} startedAt={match.started_at} busy={busy} pointsFor={pointsFor} onApply={exchange => onUpdate(editing.index, exchange)} onClose={() => setEditing(null)} />}
    {editingPenalty && mutatePenalty && staff && <PenaltyEditDialog key={`penalty-${editingPenalty.id}`} penalty={editingPenalty} athlete={`${names[editingPenalty.competitor_id]} (${t("athlete")} ${editingPenalty.competitor_id === match.a ? "A" : "B"})`} timing={{ startedAt: match.started_at ?? null, locked: match.confirmed }} busy={busy} mutatePenalty={mutatePenalty} onClose={() => setEditing(null)} />}
  </section>;
}
