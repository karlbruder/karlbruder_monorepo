import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { applyUpgrade, createUpgradeRequest, getUpgradeRequests, getUpgradeTargets } from "@/features/tournament/api/registration-upgrades";
import { getPaymentReview } from "@/features/tournament/api/payment-reviews";
import { useTournamentRegistrationPayment } from "@/features/tournament/api/use-tournament-registration-payment";
import type { OwnerRegistration } from "@/features/tournament/api/tournaments";
import type { AppLanguage } from "@/utils/app-copy";

export function RegistrationUpgrades({ registration, userId, language, staff = false, onChanged }: {
  registration: OwnerRegistration; userId: string; language: AppLanguage; staff?: boolean; onChanged: () => void;
}) {
  const en = language === "en";
  const client = useQueryClient();
  const [selected, setSelected] = useState("");
  const [checked, setChecked] = useState(false);
  const [mode, setMode] = useState<"paid" | "complimentary">("paid");
  const [success, setSuccess] = useState(false);
  const { tournament_id: tournamentId, registration_number: number } = registration;
  const version = registration.upgrade_version ?? 0;
  const enabled = registration.registration_status === "confirmed";
  const key = ["registration-upgrades", userId, tournamentId, number] as const;
  const targets = useQuery({ queryKey: [...key, "targets"], queryFn: ({ signal }) => getUpgradeTargets(userId, tournamentId, number, signal), enabled });
  const requests = useQuery({ queryKey: [...key, "requests"], queryFn: ({ signal }) => getUpgradeRequests(userId, tournamentId, number, signal), enabled });
  const proofs = useQuery({ queryKey: ["payment-reviews", userId, "detail", number], queryFn: ({ signal }) => getPaymentReview(userId, number, signal), enabled: staff });
  const payment = useTournamentRegistrationPayment(!staff && enabled ? tournamentId : undefined, !staff && enabled ? number : undefined, !staff && enabled ? userId : undefined);
  const history = registration.upgrade_history ?? [];
  const pending = requests.data?.filter(item => item.status === "pending" && item.source_version === version) ?? [];
  const target = targets.data?.find(item => String(item.offering_id) === selected);
  const chosenRequest = pending.find(item => String(item.id) === selected);
  const previous = history.reduce((sum, event) => sum + Math.round(Number(event.discount_increment) * 100), 0);
  const received = Math.round(Number(staff ? registration.verified_amount_received ?? 0 : payment.data?.amount_received ?? 0) * 100);
  const increment = target ? Math.max(0, Math.round(Number(target.amount) * 100) - received - previous) : 0;
  const money = (cents: number) => new Intl.NumberFormat(en ? "en-US" : "pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
  const mutation = useMutation({
    mutationFn: () => staff
      ? applyUpgrade(userId, tournamentId, number, { target_offering_id: mode === "paid" ? chosenRequest!.target_offering_id : target!.offering_id, expected_version: version, mode, ...(mode === "paid" ? { request_id: chosenRequest!.id } : { expected_price_amount: target!.amount, expected_received: String(registration.verified_amount_received) }), requirements_checked: checked })
      : createUpgradeRequest(userId, tournamentId, number, target!.offering_id, version),
    onSuccess: async () => {
      setSelected(""); setChecked(false); setSuccess(true); onChanged();
      await Promise.all([client.invalidateQueries({ queryKey: key }), client.invalidateQueries({ queryKey: ["payment-reviews"] }), client.invalidateQueries({ queryKey: ["staff-registrations"] }), client.invalidateQueries({ queryKey: ["staff-registration-totals"] }), client.invalidateQueries({ queryKey: ["tournaments", tournamentId] })]);
    },
  });
  if (!staff && !enabled && history.length === 0) return null;
  return <section className="registration-card registration-upgrades" aria-labelledby="upgrade-title">
    <h2 id="upgrade-title">{en ? "Registration upgrades" : "Upgrades da inscrição"}</h2>
    {staff && <p>{registration.full_name} · {number}</p>}
    {staff && proofs.isError && <p role="alert">{en ? "Could not load payment proofs." : "Não foi possível carregar os comprovantes."} <button type="button" onClick={() => void proofs.refetch()}>{en ? "Try again" : "Tentar novamente"}</button></p>}
    {staff && Array.isArray(proofs.data?.documents) && <><h3>{en ? "Payment proofs" : "Comprovantes de pagamento"}</h3><ul>{proofs.data.documents.filter(doc => doc.document_type === "payment_proof").map(doc => {
      const review = proofs.data?.reviews?.find(item => item.document_id === doc.id);
      return <li key={doc.id}>{doc.original_file_name} · {review ? (review.decision === "approved" ? (en ? "Approved" : "Aprovado") : (en ? "Rejected" : "Rejeitado")) : (en ? "Pending review" : "Em análise")}{review?.rejection_reason && ` · ${review.rejection_reason}`}</li>;
    })}</ul><a href={`/staff/payment-reviews/${encodeURIComponent(number)}`}>{en ? "Review payment proofs" : "Revisar comprovantes"}</a></>}
    {history.length > 0 && <><h3>{en ? "Upgrade history" : "Histórico de upgrades"}</h3><ul>{history.map((event, index) => <li key={index}>{event.product_name} · {money(Math.round(Number(event.price_amount) * 100))}{event.mode === "complimentary" && <> · {en ? "Complimentary upgrade" : "Upgrade gratuito"}</>}{Number(event.discount_increment) > 0 && <> · {en ? "Discount" : "Desconto"}: {money(Math.round(Number(event.discount_increment) * 100))}</>}</li>)}</ul></>}
    {enabled && <>
      {(targets.isPending || requests.isPending) && <p role="status">{en ? "Loading upgrades..." : "Carregando upgrades..."}</p>}
      {(targets.isError || requests.isError) && <p role="alert">{en ? "Could not load upgrades." : "Não foi possível carregar os upgrades."} <button type="button" onClick={() => { void targets.refetch(); void requests.refetch(); }}>{en ? "Try again" : "Tentar novamente"}</button></p>}
      {success && <p role="status">{staff ? (en ? "Upgrade saved." : "Upgrade salvo.") : (en ? "Upgrade request sent." : "Solicitação de upgrade enviada.")}</p>}
      {mutation.isError && <p role="alert">{en ? "Could not save the upgrade. The registration, price, payment or capacity may have changed. Refresh and try again." : "Não foi possível salvar o upgrade. A inscrição, o preço, o pagamento ou a capacidade podem ter mudado. Atualize e tente novamente."} <button type="button" onClick={() => { void targets.refetch(); void requests.refetch(); onChanged(); }}>{en ? "Refresh" : "Atualizar"}</button></p>}
      {targets.data && requests.data && (!staff || registration.verified_amount_received != null) && <>
        {!staff && pending.length > 0 && <ul>{pending.map(item => <li key={item.id}>{en ? "Requested" : "Solicitado"}: {item.product_name} · {money(Math.round(Number(item.quoted_amount) * 100))}{payment.data && <> · {en ? "Remaining after payments and discounts" : "Restante após pagamentos e descontos"}: {money(Math.max(0, Math.round(Number(item.quoted_amount) * 100) - received - previous))}</>}</li>)}</ul>}
        {staff && <label>{en ? "Upgrade type" : "Tipo de upgrade"}<select value={mode} onChange={event => { setMode(event.target.value as typeof mode); setSelected(""); setSuccess(false); }}><option value="paid">{en ? "Paid request" : "Solicitação paga"}</option><option value="complimentary">{en ? "Complimentary upgrade" : "Upgrade gratuito"}</option></select></label>}
        {(staff && mode === "paid" ? pending.length : targets.data.length) === 0 ? <p>{en ? "No eligible upgrades available." : "Nenhum upgrade disponível."}</p> : <form onSubmit={event => { event.preventDefault(); if (selected && (!staff || checked)) { setSuccess(false); mutation.mutate(); } }}>
          <label htmlFor="upgrade-selection">{en ? "Select an upgrade" : "Selecione um upgrade"}</label>
          <select id="upgrade-selection" value={selected} onChange={event => setSelected(event.target.value)} required><option value="">{en ? "Select" : "Selecione"}</option>{staff && mode === "paid" ? pending.map(item => <option key={item.id} value={item.id}>{item.product_name} · {money(Math.round(Number(item.quoted_amount) * 100))}</option>) : targets.data.map(item => <option key={item.offering_id} value={item.offering_id}>{item.name} · {money(Math.round(Number(item.amount) * 100))}</option>)}</select>
          {target?.description && <p>{target.description}</p>}
          {staff && mode === "complimentary" && target && <dl><div><dt>{en ? "Target price" : "Valor do upgrade"}</dt><dd>{money(Math.round(Number(target.amount) * 100))}</dd></div><div><dt>{en ? "Received" : "Recebido"}</dt><dd>{money(received)}</dd></div><div><dt>{en ? "Previous discount" : "Desconto anterior"}</dt><dd>{money(previous)}</dd></div><div><dt>{en ? "New discount" : "Novo desconto"}</dt><dd>{money(increment)}</dd></div><div><dt>{en ? "Total discount" : "Desconto total"}</dt><dd>{money(previous + increment)}</dd></div></dl>}
          {staff && <label className="registration-upgrade-check"><input type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} required /> {en ? "I checked the participation requirements." : "Conferi os requisitos de participação."}</label>}
          <button type="submit" disabled={mutation.isPending || !selected || (staff && !checked)}>{staff ? (en ? "Apply upgrade" : "Aplicar upgrade") : (en ? "Request upgrade" : "Solicitar upgrade")}</button>
        </form>}
      </>}
    </>}
  </section>;
}
