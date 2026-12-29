import { PageHeader } from "@/components/page-header";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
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
  const { t: tNavigation } = useTranslation("navigation");
  return <section>
    <PageHeader eyebrow={tNavigation("administration")} title={t(registrationNumber ? "reviewPaymentParticipation" : "paymentVerification")} breadcrumbs={registrationNumber ? [{ label: t("paymentVerification"), href: routes.staffPaymentReviews }] : []} />
    {session?.user.app_metadata?.karlbruder_role !== "admin" ? <p role="alert">{t("staffAccessRequired")}</p> : registrationNumber ?
      <PaymentReviewPanel key={`${registrationNumber}-${documentId}`} userId={session.user.id} number={registrationNumber} documentId={documentId} /> :
      <PaymentReviewQueue userId={session.user.id} onReview={(number, id) => navigate(routes.staffPaymentReviewHref(number, id))} />}
  </section>;
}
