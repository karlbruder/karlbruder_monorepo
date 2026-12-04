import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createUpgradeRequest, getUpgradeRequests, getUpgradeTargets } from "@/features/tournament/api/registration-upgrades";
import { useTournamentRegistrationPayment } from "@/features/tournament/api/use-tournament-registration-payment";
import type { OwnerRegistration } from "@/features/tournament/api/tournaments";
import type { AppLanguage } from "@/utils/app-copy";

export function RegistrationUpgrades({ registration, userId, language, onChanged }: {
  registration: OwnerRegistration; userId: string; language: AppLanguage; onChanged: () => void;
}) {
  const en = language === "en";
  const client = useQueryClient();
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
  const money = (cents: number) => new Intl.NumberFormat(en ? "en-US" : "pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
  const mutation = useMutation({
    mutationFn: () => createUpgradeRequest(userId, tournamentId, number, target!.offering_id, version),
    onSuccess: async () => {
      setSelected(""); setSuccess(true); onChanged();
      await Promise.all([client.invalidateQueries({ queryKey: ["registration-upgrade-queue"] }),client.invalidateQueries({ queryKey: key }), client.invalidateQueries({ queryKey: ["payment-reviews"] }), client.invalidateQueries({ queryKey: ["staff-registrations"] }), client.invalidateQueries({ queryKey: ["staff-registration-totals"] }), client.invalidateQueries({ queryKey: ["tournaments", tournamentId] })]);
    },
  });
  if (!enabled && history.length === 0) return null;
  return <section className="registration-card registration-upgrades" aria-labelledby="upgrade-title">
    <p className="eyebrow">{en ? "Registration" : "Inscrição"}</p>
    <h2 id="upgrade-title">{en ? "Change registration" : "Alterar inscrição"}</h2>
    {history.length > 0 && <><h3>{en ? "Change history" : "Histórico de alterações"}</h3><ul>{history.map((event, index) => <li key={index}>{event.product_name} · {money(Math.round(Number(event.price_amount) * 100))}{event.mode === "complimentary" && <> · {en ? "Complimentary upgrade" : "Upgrade gratuito"}</>}{Number(event.discount_increment) > 0 && <> · {en ? "Discount" : "Desconto"}: {money(Math.round(Number(event.discount_increment) * 100))}</>}</li>)}</ul></>}
    {enabled && <>
      {(targets.isPending || requests.isPending) && <p role="status">{en ? "Loading upgrades..." : "Carregando upgrades..."}</p>}
      {(targets.isError || requests.isError) && <p role="alert">{en ? "Could not load upgrades." : "Não foi possível carregar os upgrades."} <button type="button" onClick={() => { void targets.refetch(); void requests.refetch(); }}>{en ? "Try again" : "Tentar novamente"}</button></p>}
      {success && <p role="status">{en ? "Upgrade request sent." : "Solicitação de upgrade enviada."}</p>}
      {mutation.isError && <p role="alert">{en ? "Could not save the upgrade. The registration, price, payment or capacity may have changed. Refresh and try again." : "Não foi possível salvar o upgrade. A inscrição, o preço, o pagamento ou a capacidade podem ter mudado. Atualize e tente novamente."} <button type="button" onClick={() => { void targets.refetch(); void requests.refetch(); onChanged(); }}>{en ? "Refresh" : "Atualizar"}</button></p>}
      {targets.data && requests.data && <>
        {pending.length > 0 && <ul className="registration-upgrade-pending">{pending.map(item => <li key={item.id}>{en ? "Requested" : "Solicitado"}: {item.product_name} · {money(Math.round(Number(item.quoted_amount) * 100))}{payment.data && <> · {en ? "Remaining after payments and discounts" : "Restante após pagamentos e descontos"}: {money(Math.max(0, Math.round(Number(item.quoted_amount) * 100) - received - previous))}</>}</li>)}</ul>}
        {targets.data.length === 0 ? <p>{en ? "No eligible upgrades available." : "Nenhum upgrade disponível."}</p> : <form className="registration-upgrade-form" onSubmit={event => { event.preventDefault(); if (selected) { setSuccess(false); mutation.mutate(); } }}>
          <div className="registration-field"><label htmlFor="upgrade-selection">{en ? "Select a registration type" : "Selecione um tipo de inscrição"}</label>
          <select id="upgrade-selection" value={selected} onChange={event => setSelected(event.target.value)} required><option value="">{en ? "Select" : "Selecione"}</option>{targets.data.map(item => <option key={item.offering_id} value={item.offering_id}>{item.name} · {money(Math.round(Number(item.amount) * 100))}</option>)}</select></div>
          {target?.description && <p>{target.description}</p>}
          <p className="muted">{en ? "Your current registration stays active until staff verifies the payment and applies your request." : "Sua inscrição atual continua válida até a equipe conferir o pagamento e aplicar a solicitação."}</p>
          <button className="registration-submit" type="submit" disabled={mutation.isPending || !selected}>{en ? "Change" : "Alterar"}</button>
        </form>}
      </>}
    </>}
  </section>;
}
