import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Match, MatchExchange, Penalty } from "@/features/brackets/api/schemas";
import { ActionTime } from "@/features/brackets/components/action-time";
import { exchangeKinds } from "@/features/brackets/utils/bracket-view";
import { matchPenalties } from "@/features/brackets/utils/penalty-effects";
import { parseInstant } from "@/features/brackets/utils/exchange-time";

export type MatchLogEntry = { type: "exchange"; exchange: MatchExchange; index: number; time?: string | null }
  | { type: "penalty"; penalty: Penalty; time?: string | null };

export type MatchLogAthlete = { side: "a" | "b" | "none"; name: string };

/**
 * Exchanges and cards in the order they happened.
 * Passing `renderEntryActions` adds the actions column and shows the private card reasons.
 */
export function MatchActionLog({ match, exchanges, names, penalties, pointsFor, renderEntryActions, children }: {
  match: Match;
  exchanges: MatchExchange[];
  names: Record<string, string>;
  penalties: Penalty[];
  pointsFor: (exchange: MatchExchange) => number;
  renderEntryActions?: (entry: MatchLogEntry, athlete: MatchLogAthlete) => ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation("bracket");
  const entries: MatchLogEntry[] = [
    ...exchanges.map((exchange, index): MatchLogEntry => ({ type: "exchange", exchange, index, time: exchange.occurred_at })),
    ...matchPenalties(penalties, match.id).map((penalty): MatchLogEntry => ({ type: "penalty", penalty, time: penalty.issued_at })),
  ];
  const timeValue = (entry: MatchLogEntry) => entry.time ? parseInstant(entry.time) : Number.POSITIVE_INFINITY;
  entries.sort((a, b) => timeValue(a) - timeValue(b));
  const colorLabel = (penalty: Penalty) => t(penalty.color === "white" ? "white" : penalty.color === "yellow" ? "yellow" : penalty.color === "red" ? "red" : "black");
  return <section className="bc-action-log" aria-label={t("matchActionLog")}>
    <h3>{t("matchActionLog")}</h3>
    <div className="bc-table-wrap bc-action-log-table">
      <table className="bc-history bc-operation-log" aria-label={t("matchActionLog")}>
        <thead><tr>{["logEntry", "athleteLabel", "action", "logPoints", "time", ...(renderEntryActions ? ["logActions"] : [])].map(key => <th key={key} scope="col">{t(key)}</th>)}</tr></thead>
        <tbody>{entries.map(entry => {
          const exchange = entry.type === "exchange" ? entry.exchange : undefined;
          const penalty = entry.type === "penalty" ? entry.penalty : undefined;
          const side = exchange?.side ?? (penalty?.competitor_id === match.a ? "a" : "b");
          const name = side === "none" ? "—" : names[match[side]];
          return <tr key={entry.type === "exchange" ? `exchange-${entry.index}` : `penalty-${entry.penalty.id}`}>
            <td>{entry.type === "exchange" ? t("logExchangeNumber", { number: entry.index + 1 }) : t("logPenalty")}</td>
            <td className={`bc-text-${side}`}>{name}</td>
            <td>{exchange ? t(exchangeKinds[exchange.kind]) : penalty && <><span className={`bc-log-card bc-penalty-${penalty.color}`}><span className="bc-card-icon" aria-hidden="true">{penalty.color === "white" && <span className="bc-warning-icon" aria-hidden="true">⚠</span>}</span>{penalty.color === "white" ? t("whiteCard") : `${t("card")} ${colorLabel(penalty)}`}</span>{renderEntryActions && penalty.reason && <small className="bc-log-note">{penalty.reason}</small>}</>}</td>
            <td className={exchange ? `bc-text-${side}` : undefined}>{exchange ? `+${pointsFor(exchange)}` : penalty?.deduction != null ? t("deductionPoints", { count: penalty.deduction }) : "—"}</td>
            <td><ActionTime startedAt={match.started_at} occurredAt={entry.time} /></td>
            {renderEntryActions && <td>{renderEntryActions(entry, { side, name })}</td>}
          </tr>;
        })}{!entries.length && <tr><td colSpan={renderEntryActions ? 6 : 5}>{t("noMatchActions")}</td></tr>}</tbody>
      </table>
    </div>
    {children}
  </section>;
}
