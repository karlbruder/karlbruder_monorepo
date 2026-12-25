import { useState } from "react";
import { useTranslation } from "react-i18next";
import { EditDialog } from "@/components/edit-dialog";
import type { MatchExchange } from "@/features/brackets/api/competition";
import { OffsetTimeInput } from "@/features/brackets/components/offset-time-input";
import { exchangeKinds } from "@/features/brackets/utils/competition-view";

export function ExchangeEditDialog({ exchange, number, names, startedAt, busy, pointsFor, onApply, onClose }: {
  exchange: MatchExchange;
  number: number;
  names: { a: string; b: string };
  startedAt?: string | null;
  busy: boolean;
  pointsFor: (exchange: MatchExchange) => number;
  onApply: (exchange: MatchExchange) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("competition");
  const [draft, setDraft] = useState(exchange);
  const scoring = draft.kind !== "none" && draft.kind !== "inconclusive";
  return <EditDialog title={t("editExchangeTitle", { number })} closeLabel={t("cancelExchangeEdit")} busy={busy} onClose={onClose}>
    <form className="bc-fields bc-exchange-edit" onSubmit={event => {
      event.preventDefault();
      if (busy) return;
      onApply(draft);
      onClose();
    }}>
      <label>{t("exchangeTarget")}
        <select value={draft.kind} disabled={busy} onChange={event => {
          const kind = event.target.value as MatchExchange["kind"];
          setDraft(current => ({ ...current, kind, side: kind === "none" || kind === "inconclusive" ? "none" : current.side === "none" ? "a" : current.side }));
        }}>
          {(Object.keys(exchangeKinds) as MatchExchange["kind"][]).map(kind => <option key={kind} value={kind}>{t(exchangeKinds[kind])}</option>)}
        </select>
      </label>
      <label>{t("athleteLabel")}
        <select value={draft.side} disabled={busy || !scoring} onChange={event => setDraft(current => ({ ...current, side: event.target.value as MatchExchange["side"] }))}>
          {!scoring && <option value="none">{t("noOne")}</option>}
          <option value="a">{names.a} · {t("athleteA")}</option>
          <option value="b">{names.b} · {t("athleteB")}</option>
        </select>
      </label>
      <label>{t("logPoints")}<input type="number" readOnly value={pointsFor(draft)} /></label>
      <OffsetTimeInput label={t("exchangeTimeAria", { number })} startedAt={startedAt} occurredAt={draft.occurred_at} disabled={busy} onChange={occurredAt => setDraft(current => ({ ...current, occurred_at: occurredAt }))} />
      <p className="bc-muted">{t("exchangeEditHelp")}</p>
      <div className="bc-actions"><button type="button" disabled={busy} onClick={onClose}>{t("cancelExchangeEdit")}</button><button type="submit" className="bc-primary" disabled={busy}>{t("applyExchangeEdit")}</button></div>
    </form>
  </EditDialog>;
}
