import { Link } from "react-router-dom";
import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EditDialog } from "@/components/edit-dialog";
import { applyUpgrade, getUpgradeRequests, getUpgradeTargets } from "@/features/tournament/api/registration-upgrades";
import type { OwnerRegistration } from "@/features/tournament/api/tournaments";
import { cents, formatRegistrationMoney, registrationDiscount } from "@/features/tournament/utils/registration-money";
import type { AppLanguage } from "@/utils/app-copy";

type Mode = "paid" | "complimentary";
type Props = { registration: OwnerRegistration; userId: string; language: AppLanguage; onChanged: () => Promise<unknown> };
type Choice = { id: number; targetId: number; name: string; amount: string; description?: string };

export function StaffRegistrationUpgrades({ registration, userId, language, onChanged }: Props) {
  const en = language === "en";
  const client = useQueryClient();
  const formId = useId();
  const [mode, setMode] = useState<Mode | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const number = registration.registration_number;
  const tournamentId = registration.tournament_id;
  const version = registration.upgrade_version ?? 0;
  const key = ["registration-upgrades", userId, tournamentId, number];
  const enabled = registration.registration_status === "confirmed";
  const targets = useQuery({ queryKey: [...key, "targets"], queryFn: ({ signal }) => getUpgradeTargets(userId, tournamentId, number, signal), enabled });
  const requests = useQuery({ queryKey: [...key, "requests"], queryFn: ({ signal }) => getUpgradeRequests(userId, tournamentId, number, signal), enabled });
  const pending = requests.data?.filter(item => item.status === "pending" && item.source_version === version) ?? [];
  const paidChoices = pending.map(item => ({ id: item.id, targetId: item.target_offering_id, name: item.product_name, amount: item.quoted_amount }));
  const freeChoices = (targets.data ?? []).map(item => ({ id: item.offering_id, targetId: item.offering_id, name: item.name, amount: item.amount, description: item.description }));
  const choices: Choice[] = mode === "paid" ? paidChoices : freeChoices;
  const choice = choices.length === 1 ? choices[0] : choices.find(item => item.id === selected);
  const received = registration.verified_amount_received;
  const prior = registrationDiscount(registration);
  const mutation = useMutation({
    mutationFn: (decision: Parameters<typeof applyUpgrade>[3]) => applyUpgrade(userId, tournamentId, number, decision),
    onSuccess: async () => {
      setSaved(true);
      setMode(null);
      await Promise.all([client.invalidateQueries({ queryKey: ["registration-upgrade-queue"] }),onChanged(), client.invalidateQueries({ queryKey: key }), client.invalidateQueries({ queryKey: ["staff-registrations"] }), client.invalidateQueries({ queryKey: ["staff-registration-totals"] }), client.invalidateQueries({ queryKey: ["payment-reviews"] }), client.invalidateQueries({ queryKey: ["tournaments", tournamentId] })]);
    },
  });
  async function refresh() {
    setRefreshing(true);
    try {
      await Promise.all([targets.refetch({ throwOnError: true }), requests.refetch({ throwOnError: true }), onChanged()]);
      mutation.reset();
    } catch {
      // Keep the failed decision blocked until the refreshed preview is available.
    } finally { setRefreshing(false); }
  }
  function openEditor(next: Mode) {
    setMode(next);
    mutation.reset();
    setSelected(null);
    setSaved(false);
  }
  if (!enabled) return <div className="record-upgrades">
    <div className="record-upgrade-actions"><button type="button" disabled>{en ? "Change registration" : "Alterar Inscrição"}</button></div>
    <p className="muted">{en ? "Available after the registration is confirmed." : "Disponível após a confirmação da inscrição."}</p>
  </div>;
  if (targets.isError || requests.isError) return <p role="alert">{en ? "Registration options unavailable." : "Opções de inscrição indisponíveis."} <button type="button" onClick={() => void refresh()}>{en ? "Try again" : "Tentar novamente"}</button></p>;
  if (targets.isPending || requests.isPending) return <p role="status">{en ? "Loading registration options…" : "Carregando opções de inscrição…"}</p>;
  const money = (value: number) => formatRegistrationMoney(value, language);
  const remaining = choice && received != null ? Math.max(0, cents(choice.amount) - cents(received) - prior) : 0;
  return <div className="record-upgrades">
    {saved && <p role="status">{en ? "Registration updated." : "Inscrição alterada."}</p>}
    <div className="record-upgrade-actions">
      {paidChoices.length > 0 && <button type="button" disabled={mutation.isPending} aria-haspopup="dialog" onClick={event => { event.currentTarget.focus(); openEditor("paid"); }}>{en ? "Review paid request" : "Revisar solicitação paga"}</button>}
      <button type="button" disabled={mutation.isPending || freeChoices.length === 0} aria-haspopup="dialog" onClick={event => { event.currentTarget.focus(); openEditor("complimentary"); }}>{en ? "Change registration" : "Alterar Inscrição"}</button>
    </div>
    {freeChoices.length === 0 && <p className="muted">{en ? "No registration changes are available." : "Não há opções de alteração disponíveis para esta inscrição."}</p>}
    {mode && choices.length > 0 && <EditDialog title={mode === "paid" ? (en ? "Review request" : "Revisar solicitação") : (en ? "Change registration" : "Alterar Inscrição")}
      closeLabel={en ? "Close" : "Fechar"} busy={mutation.isPending} onClose={() => setMode(null)}>
      <section className="record-upgrade-preview">
        {choices.length > 1 && <fieldset disabled={mutation.isPending}><legend>{en ? "Destination tier" : "Tipo de inscrição de destino"}</legend>{choices.map(item =>
          <label className="record-choice" key={item.id}><input type="radio" name={formId} checked={selected === item.id} onChange={() => setSelected(item.id)} />{item.name} · {money(cents(item.amount))}</label>
        )}</fieldset>}
        {choice && <>
          <p className="record-transition"><span>{registration.product_name ?? (en ? "Unavailable" : "Indisponível")}</span> → <strong>{choice.name}</strong></p>
          {choice.description && <details><summary>{en ? "Description" : "Descrição"}</summary><p>{choice.description}</p></details>}
          {received == null ? <p role="status">{en ? "Verified receipts unavailable." : "Recebido verificado indisponível."}</p> : <>
            <dl className="record-ledger">
              <div><dt>{en ? "Destination tier price" : "Preço da inscrição de destino"}</dt><dd>{money(cents(choice.amount))}</dd></div>
              <div><dt>{en ? "Verified receipts" : "Recebido verificado"}</dt><dd>{money(cents(received))}</dd></div>
              <div><dt>{en ? "Previous discount" : "Desconto anterior"}</dt><dd>{money(prior)}</dd></div>
              {mode === "complimentary" && <div><dt>{en ? "Total discount" : "Desconto total"}</dt><dd>{money(prior + remaining)}</dd></div>}
              <div className="record-ledger-result"><dt>{mode === "paid" ? (en ? "Remaining to cover" : "Valor restante") : (en ? "New discount" : "Novo desconto")}</dt><dd>{money(remaining)}</dd></div>
            </dl>
            {mode === "paid" && remaining > 0 && <p className="review-notice" id={`${formId}-payment-reason`}>
              {en ? `Verify another ${money(remaining)} in payments before applying this request.` : `Confirme mais ${money(remaining)} em pagamentos antes de aplicar esta solicitação.`}{" "}
              <Link to={`/staff/payment-reviews/${encodeURIComponent(number)}`}>{en ? "Review payment proofs" : "Revisar comprovantes"}</Link>
            </p>}
            <UpgradeConfirmation key={JSON.stringify([mode, choice.id, choice.amount, received, prior, version, mutation.isError])} mode={mode} en={en}
              busy={mutation.isPending} onCancel={() => setMode(null)}
              blocked={mutation.isPending || mutation.isError || (mode === "paid" && remaining > 0)}
              onConfirm={() => mutation.mutate({ target_offering_id: choice.targetId, expected_version: version, mode, requirements_checked: true,
                ...(mode === "paid" ? { request_id: choice.id } : { expected_price_amount: choice.amount, expected_received: String(received) }) })} />
          </>}
        </>}
      </section>
      {mutation.isError && <p role="alert">{en ? "Could not change registration. The registration, price, payment or capacity may have changed." : "Não foi possível alterar a inscrição. A inscrição, o preço, o pagamento ou a capacidade podem ter mudado."} <button type="button" disabled={refreshing} onClick={() => void refresh()}>{en ? "Refresh" : "Atualizar"}</button></p>}
    </EditDialog>}
  </div>;
}

function UpgradeConfirmation({ mode, en, blocked, busy, onConfirm, onCancel }: { mode: Mode; en: boolean; blocked: boolean; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const [checked, setChecked] = useState(false);
  return <form onSubmit={event => { event.preventDefault(); if (checked && !blocked) onConfirm(); }}>
    <label className="record-choice"><input type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} required />
      {en ? "I checked the participation requirements." : "Conferi os requisitos de participação."}
    </label>
    <div className="edit-dialog-actions"><button type="submit" className="registration-submit" disabled={blocked || !checked}>{mode === "paid" ? (en ? "Apply request" : "Aplicar solicitação") : (en ? "Confirm change" : "Confirmar alteração")}</button>
    <button type="button" disabled={busy} onClick={onCancel}>{en ? "Cancel" : "Cancelar"}</button></div>
  </form>;
}
