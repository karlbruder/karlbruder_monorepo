import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { PaymentReviewQueue } from "@/features/tournament/staff/components/payment-review-queue";
import { PaymentReviewPanel } from "@/features/tournament/staff/components/payment-review-panel";
import "@/features/tournament/staff/components/payment-reviews.css";
import { routes } from "@/routes";

export function PaymentReviewRoute() {
  const { session } = useAuthSession();
  const { registrationNumber } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const documentId = Number(params.get("document_id")) || undefined;
  const { t } = useTranslation("common");
  return <section>
    {registrationNumber && <Link to={routes.staffPaymentReviews}>← {t("proofsAwaitingReview")}</Link>}
    <h1>{t(registrationNumber ? "reviewPaymentParticipation" : "paymentVerification")}</h1>
    {session?.user.app_metadata?.karlbruder_role !== "admin" ? <p role="alert">{t("staffAccessRequired")}</p> : registrationNumber ?
      <PaymentReviewPanel key={`${registrationNumber}-${documentId}`} userId={session.user.id} number={registrationNumber} documentId={documentId} /> :
      <PaymentReviewQueue userId={session.user.id} onReview={(number, id) => navigate(routes.staffPaymentReviewHref(number, id))} />}
  </section>;
}
