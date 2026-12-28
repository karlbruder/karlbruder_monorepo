import { useTranslation } from "react-i18next";
import { usePaymentReview } from "@/features/tournament/staff/hooks/use-payment-reviews";
import { formatRegistrationMoney } from "@/features/tournament/staff/utils/format-registration-money";
import { cents, registrationDiscount } from "@/features/tournament/staff/utils/registration-payment-amounts";
import { useLanguage } from "@/hooks/use-language";
import { routes } from "@/routes";
import type { OwnerRegistration } from "@/features/tournament/api/schemas";

export function StaffRegistrationPayments({ registration, userId }: {
  registration: OwnerRegistration; userId: string;
}) {
  const { t } = useTranslation("registration");
  const { t: tCommon } = useTranslation("common");
  const { locale } = useLanguage();
  const number = registration.registration_number;
  const proofs = usePaymentReview(userId, number);
  const documents = proofs.data?.documents?.filter(doc => doc.document_type === "payment_proof");
  const history = registration.upgrade_history ?? [];
  const discount = registrationDiscount(registration);
  const money = (value: number) => formatRegistrationMoney(value, locale);
  return <section className="staff-record-panel">
    <h2>{t("payments")}</h2>
    <dl className="record-money">
      <div><dt>{t("verifiedReceipts")}</dt><dd>{registration.verified_amount_received == null ? tCommon("unavailable") : money(cents(registration.verified_amount_received))}</dd></div>
      {discount > 0 && <div><dt>{t("grantedDiscounts")}</dt><dd>−{money(discount)}</dd></div>}
    </dl>
    <div className="record-subheading">
      <h3>{t("paymentProofs")}</h3>
      {Boolean(documents?.length) && <a href={routes.staffPaymentReviewHref(number)}>{t("reviewPaymentProofs")}</a>}
    </div>
    {proofs.isPending && <p role="status">{t("loadingPaymentProofs")}</p>}
    {proofs.isError && <p role="alert">{t("couldNotLoadPaymentProofs")} <button type="button" onClick={() => void proofs.refetch()}>{tCommon("retry")}</button></p>}
    {documents?.length === 0 && <p className="muted">{t("noPaymentProofsSubmitted")}</p>}
    {Boolean(documents?.length) && <ul className="record-proof-list">{documents?.map(doc => {
      const review = proofs.data?.reviews?.find(item => item.document_id === doc.id);
      const label = !review ? tCommon("pendingReview") : review.decision === "approved" ? tCommon("approved") : tCommon("rejected");
      return <li key={doc.id}><span>{doc.original_file_name}</span><strong>{label}</strong>{review?.rejection_reason && <p>{review.rejection_reason}</p>}</li>;
    })}</ul>}
    {history.length > 0 && <details className="record-history"><summary>{t("registrationChanges")} ({history.length})</summary>
      <ul>{history.map((event, i) => <li key={i}>
        <strong>{event.product_name}</strong> · {money(cents(event.price_amount))} · {event.mode === "complimentary" ? t("complimentaryChange") : t("paidChange")}
        {cents(event.discount_increment) > 0 && <> · {t("discount")}: {money(cents(event.discount_increment))}</>}
        {" · "}<time dateTime={event.created_at}>{new Date(event.created_at).toLocaleDateString(locale)}</time>
      </li>)}</ul>
    </details>}
  </section>;
}
