import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { MatchExchange } from "@/features/brackets/api/competition";
import { ActionTime } from "@/features/brackets/components/action-time";
import { ExchangeEditDialog } from "@/features/brackets/components/exchange-edit-dialog";
import { exchangeKinds } from "@/features/brackets/utils/competition-view";

export function ExchangeLog({ exchanges, names, startedAt, busy, pointsFor, onUpdate, onRemove }: {
  exchanges: MatchExchange[];
  names: { a: string; b: string };
  startedAt?: string | null;
  busy: boolean;
  pointsFor: (exchange: MatchExchange) => number;
  onUpdate: (index: number, exchange: MatchExchange) => void;
  onRemove: (index: number) => void;
}) {
  const { t } = useTranslation("competition");
  const [editing, setEditing] = useState<number | null>(null);
  return <>
    <h3>{t("exchangeLog")}</h3>
    <div className="bc-table-wrap bc-exchange-log">
      <table className="bc-history bc-operation-log" aria-label={t("exchangeLog")}>
        <thead><tr>{["exchange", "athleteLabel", "exchangeTarget", "logPoints", "time", "logActions"].map(key => <th key={key} scope="col">{t(key)}</th>)}</tr></thead>
        <tbody>{exchanges.map((exchange, index) => <tr key={index}>
          <td>{index + 1}</td>
          <td className={`bc-text-${exchange.side}`}>{exchange.side === "none" ? t("noOne") : names[exchange.side]}</td>
          <td>{t(exchangeKinds[exchange.kind])}</td>
          <td className={`bc-text-${exchange.side}`}>+{pointsFor(exchange)}</td>
          <td><ActionTime startedAt={startedAt} occurredAt={exchange.occurred_at} /></td>
          <td><div className="bc-actions">
            <button type="button" className="bc-icon-button" disabled={busy} aria-label={t("editExchangeTitle", { number: index + 1 })} onClick={() => setEditing(index)}>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.5 2.5 13.5 4.5 6 12H4v-2zM10.2 3.8l2 2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <button type="button" className="bc-icon-button" disabled={busy} aria-label={t("removeExchangeAria", { number: index + 1 })} onClick={() => onRemove(index)}>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h10M6 4V3h4v1m-5 2v6m3-6v6m3-6v6M4 4l.6 9h6.8L12 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </div></td>
        </tr>)}{!exchanges.length && <tr><td colSpan={6}>{t("noExchangesRecorded")}</td></tr>}</tbody>
      </table>
    </div>
    {editing !== null && exchanges[editing] && <ExchangeEditDialog key={editing} exchange={exchanges[editing]} number={editing + 1} names={names} startedAt={startedAt} busy={busy} pointsFor={pointsFor} onApply={exchange => onUpdate(editing, exchange)} onClose={() => setEditing(null)} />}
  </>;
}
