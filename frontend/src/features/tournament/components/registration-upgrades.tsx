import { useTranslation } from "react-i18next";
import { useRef, useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createUpgradeRequest, getUpgradeRequests, getUpgradeTargets } from "@/features/tournament/api/registration-upgrades";
import { useTournamentRegistrationPayment } from "@/features/tournament/hooks/use-tournament-registration-payment";
import type { OwnerRegistration } from "@/features/tournament/api/schemas";
export function RegistrationUpgrades({ registration, userId, onChanged }: {
  registration: OwnerRegistration; userId: string; onChanged: () => void;
}) {
  const { t } = useTranslation("registration");
  const { t: tCommon } = useTranslation("common");
  const { locale } = useLanguage();
  const client = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const [selected, setSelected] = useState("");
  const [success, setSuccess] = useState(false);
  const { tournament_id: tournamentId, registration_number: number } = registration;
  const version = registration.upgrade_version ?? 0;
  const enabled = registration.registration_status === "confirmed";
  const key = ["registration-upgrades", userId, tournamentId, number] as const;
  const targets = useQuery({ queryKey: [...key, "targets"], queryFn: ({ signal }) => getUpgradeTargets(userId, tournamentId, number, signal), enabled });
  const requests = useQuery({ queryKey: [...key, "requests"], queryFn: ({ signal }) => getUpgradeRequests(userId, tournamentId, number, signal), enabled });
  const payment = useTournamentRegistrationPayment(enabled ? tournamentId : undefined, enabled ? number : undefined, enabled ? userId : undefined);
  const history = registration.upgrade_history ?? [];
  const pending = requests.data?.filter(item => item.status === "pending" && item.source_version === version) ?? [];
  const target = targets.data?.find(item => String(item.offering_id) === selected);
  const previous = history.reduce((sum, event) => sum + Math.round(Number(event.discount_increment) * 100), 0);
  const received = Math.round(Number(payment.data?.amount_received ?? 0) * 100);
  const money = (cents: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(cents / 100);
  const mutation = useMutation({
    mutationFn: () => createUpgradeRequest(userId, tournamentId, number, target!.offering_id, version),
    onSuccess: async () => {
      form.current?.dispatchEvent(new Event("form-saved", { bubbles: true }));
      setSelected(""); setSuccess(true); onChanged();
      await Promise.all([client.invalidateQueries({ queryKey: ["registration-upgrade-queue"] }),client.invalidateQueries({ queryKey: key }), client.invalidateQueries({ queryKey: ["payment-reviews"] }), client.invalidateQueries({ queryKey: ["staff-registrations"] }), client.invalidateQueries({ queryKey: ["staff-registration-totals"] }), client.invalidateQueries({ queryKey: ["tournaments", tournamentId] })]);
    },
  });
  if (!enabled && history.length === 0) return null;
  return <section className="registration-card registration-upgrades" aria-labelledby="upgrade-title">
    <p className="eyebrow">{tCommon("registration")}</p>
    <h2 id="upgrade-title">{t("changeRegistration")}</h2>
    {history.length > 0 && <><h3>{t("changeHistory")}</h3><ul>{history.map((event, index) => <li key={index}>{event.product_name} · {money(Math.round(Number(event.price_amount) * 100))}{event.mode === "complimentary" && <> · {t("complimentaryUpgrade")}</>}{Number(event.discount_increment) > 0 && <> · {t("discount")}: {money(Math.round(Number(event.discount_increment) * 100))}</>}</li>)}</ul></>}
    {enabled && <>
      {(targets.isPending || requests.isPending) && <p role="status">{t("loadingUpgrades")}</p>}
      {(targets.isError || requests.isError) && <p role="alert">{t("couldNotLoadUpgrades")} <button type="button" onClick={() => { void targets.refetch(); void requests.refetch(); }}>{tCommon("retry")}</button></p>}
      {success && <p role="status">{t("upgradeRequestSent")}</p>}
      {mutation.isError && <p role="alert">{t("couldNotSaveUpgrade")} <button type="button" onClick={() => { void targets.refetch(); void requests.refetch(); onChanged(); }}>{tCommon("refresh")}</button></p>}
      {targets.data && requests.data && <>
        {pending.length > 0 && <ul className="registration-upgrade-pending">{pending.map(item => <li key={item.id}>{t("requested")}: {item.product_name} · {money(Math.round(Number(item.quoted_amount) * 100))}{payment.data && <> · {t("remainingAfterPayments")}: {money(Math.max(0, Math.round(Number(item.quoted_amount) * 100) - received - previous))}</>}</li>)}</ul>}
        {targets.data.length === 0 ? <p>{t("noEligibleUpgrades")}</p> : <form ref={form} className="registration-upgrade-form" onSubmit={event => { event.preventDefault(); if (selected) { setSuccess(false); mutation.mutate(); } }}>
          <div className="registration-field"><label htmlFor="upgrade-selection">{t("selectRegistrationType")}</label>
          <select id="upgrade-selection" value={selected} onChange={event => setSelected(event.target.value)} required><option value="">{tCommon("select")}</option>{targets.data.map(item => <option key={item.offering_id} value={item.offering_id}>{item.name} · {money(Math.round(Number(item.amount) * 100))}</option>)}</select></div>
          {target?.description && <p>{target.description}</p>}
          <p className="muted">{t("currentRegistrationStaysActive")}</p>
          <button className="registration-submit" type="submit" disabled={mutation.isPending || !selected}>{t("change")}</button>
        </form>}
      </>}
    </>}
  </section>;
}
