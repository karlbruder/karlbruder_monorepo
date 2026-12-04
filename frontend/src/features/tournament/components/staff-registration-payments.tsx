import { usePaymentReview } from "@/features/tournament/api/payment-reviews";
import type { OwnerRegistration } from "@/features/tournament/api/tournaments";
import { cents, formatRegistrationMoney, registrationDiscount } from "@/features/tournament/utils/registration-money";
import type { AppLanguage } from "@/utils/app-copy";

export function StaffRegistrationPayments({ registration, userId, language }: {
  registration: OwnerRegistration; userId: string; language: AppLanguage;
}) {
  const en = language === "en";
  const number = registration.registration_number;
  const proofs = usePaymentReview(userId, number);
  const documents = proofs.data?.documents?.filter(doc => doc.document_type === "payment_proof");
  const history = registration.upgrade_history ?? [];
  const discount = registrationDiscount(registration);
  const money = (value: number) => formatRegistrationMoney(value, language);
  return <section className="staff-record-panel">
    <h2>{en ? "Payments" : "Pagamentos"}</h2>
    <dl className="record-money">
      <div><dt>{en ? "Verified receipts" : "Recebido verificado"}</dt><dd>{registration.verified_amount_received == null ? (en ? "Unavailable" : "Indisponível") : money(cents(registration.verified_amount_received))}</dd></div>
      {discount > 0 && <div><dt>{en ? "Granted discounts" : "Descontos concedidos"}</dt><dd>−{money(discount)}</dd></div>}
    </dl>
    <div className="record-subheading">
      <h3>{en ? "Payment proofs" : "Comprovantes de pagamento"}</h3>
      {Boolean(documents?.length) && <a href={`/staff/payment-reviews/${encodeURIComponent(number)}`}>{en ? "Review payment proofs" : "Revisar comprovantes"}</a>}
    </div>
    {proofs.isPending && <p role="status">{en ? "Loading payment proofs…" : "Carregando comprovantes…"}</p>}
    {proofs.isError && <p role="alert">{en ? "Could not load payment proofs." : "Não foi possível carregar os comprovantes."} <button type="button" onClick={() => void proofs.refetch()}>{en ? "Try again" : "Tentar novamente"}</button></p>}
    {documents?.length === 0 && <p className="muted">{en ? "No payment proofs submitted." : "Nenhum comprovante enviado."}</p>}
    {Boolean(documents?.length) && <ul className="record-proof-list">{documents?.map(doc => {
      const review = proofs.data?.reviews?.find(item => item.document_id === doc.id);
      const label = !review ? (en ? "Pending review" : "Em análise") : review.decision === "approved" ? (en ? "Approved" : "Aprovado") : (en ? "Rejected" : "Rejeitado");
      return <li key={doc.id}><span>{doc.original_file_name}</span><strong>{label}</strong>{review?.rejection_reason && <p>{review.rejection_reason}</p>}</li>;
    })}</ul>}
    {history.length > 0 && <details className="record-history"><summary>{en ? "Registration changes" : "Alterações da inscrição"} ({history.length})</summary>
      <ul>{history.map((event, i) => <li key={i}>
        <strong>{event.product_name}</strong> · {money(cents(event.price_amount))} · {event.mode === "complimentary" ? (en ? "Complimentary change" : "Alteração sem cobrança") : (en ? "Paid change" : "Alteração paga")}
        {cents(event.discount_increment) > 0 && <> · {en ? "Discount" : "Desconto"}: {money(cents(event.discount_increment))}</>}
        {" · "}<time dateTime={event.created_at}>{new Date(event.created_at).toLocaleDateString(en ? "en-US" : "pt-BR")}</time>
      </li>)}</ul>
    </details>}
  </section>;
}
