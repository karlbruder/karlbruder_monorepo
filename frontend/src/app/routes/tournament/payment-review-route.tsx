import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { PaymentReviewQueue } from "@/features/tournament/components/payment-review-queue";
import { PaymentReviewPanel } from "@/features/tournament/components/payment-review-panel";
import { useLanguage } from "@/hooks/use-language";
import { appCopy } from "@/utils/app-copy";
import "@/features/tournament/components/payment-reviews.css";

export function PaymentReviewRoute() {
  const { session } = useAuthSession();
  const { language } = useLanguage();
  const { registrationNumber } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const documentId = Number(params.get("document_id")) || undefined;
  const t = (key: Parameters<typeof appCopy>[1]) => appCopy(language, key);
  return <section>
    {registrationNumber && <Link to="/staff/payment-reviews">← {t("Comprovantes aguardando análise")}</Link>}
    <h1>{t(registrationNumber ? "Conferir pagamento e participação" : "Conferência de pagamentos")}</h1>
    {session?.user.app_metadata?.karlbruder_role !== "admin" ? <p role="alert">{t("Acesso restrito à equipe.")}</p> : registrationNumber ?
      <PaymentReviewPanel key={`${registrationNumber}-${documentId}`} userId={session.user.id} number={registrationNumber} language={language} documentId={documentId} /> :
      <PaymentReviewQueue userId={session.user.id} language={language} onReview={(number, id) => navigate(`/staff/payment-reviews/${encodeURIComponent(number)}?document_id=${id}`)} />}
  </section>;
}
