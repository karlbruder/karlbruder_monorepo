import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Standing } from "@/features/brackets/api/competition";

export function RemainingOrderPanel({
  title,
  rows,
  busy,
  onSubmit,
  onCancel,
}: {
  title: string;
  rows: Standing[];
  busy: boolean;
  onSubmit: (resolvedIds: number[]) => void;
  onCancel?: () => void;
}) {
  const { t: tr } = useTranslation("competition");
  const [order, setOrder] = useState(rows.map(row => row.id));
  const names = Object.fromEntries(rows.map(row => [row.id, row.name]));
  const move = (index: number, direction: -1 | 1) => {
    const next = [...order];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
  };
  return (
    <section className="bc-panel" aria-label={title}>
      <h3>{title}</h3>
      <p className="bc-muted">{tr("remainingOrderHelp")}</p>
      <ol className="bc-remaining-order">
        {order.map((id, index) => (
          <li key={id}>
            <strong>{names[id]}</strong>
            <span className="bc-actions">
              <button type="button" disabled={busy || index === 0} onClick={() => move(index, -1)}>{tr("moveAthleteUp")}</button>
              <button type="button" disabled={busy || index === order.length - 1} onClick={() => move(index, 1)}>{tr("moveAthleteDown")}</button>
            </span>
          </li>
        ))}
      </ol>
      <button type="button" className="bc-primary" disabled={busy || !order.length} onClick={() => onSubmit(order)}>
        {tr("saveRemainingOrder")}
      </button>
      {onCancel && <button type="button" disabled={busy} onClick={onCancel}>{tr("cancelTieResolution")}</button>}
    </section>
  );
}
