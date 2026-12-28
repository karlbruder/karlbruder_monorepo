import { useTranslation } from "react-i18next";
import { PaymentReviewRequestError } from "@/features/tournament/staff/api/payment-reviews";
import { usePaymentReview } from "@/features/tournament/staff/hooks/use-payment-reviews";
import { PaymentReviewForm } from "@/features/tournament/staff/components/payment-review-form";

export function PaymentReviewPanel({ userId, number, documentId }: {
  userId: string; number: string; documentId?: number;
}) {
  const query = usePaymentReview(userId, number, documentId);
  const { t } = useTranslation("common");
  if (query.isPending) return <p role="status">{t("loadingReviews")}</p>;
  if (query.isError && (!query.data || (query.error instanceof PaymentReviewRequestError && [403, 404].includes(query.error.status)))) return <>
    <p role="alert">{t(query.error instanceof PaymentReviewRequestError && query.error.status === 403 ? "staffAccessRequired" : query.error instanceof PaymentReviewRequestError && query.error.status === 404 ? "reviewNotFound" : "couldNotLoadPaymentReviews")}</p>
    <button onClick={() => void query.refetch()}>{t("retry")}</button>
  </>;
  if (!query.data) return null;
  return <>{query.isError && <p role="alert">{t("couldNotLoadPaymentReviews")}</p>}<PaymentReviewForm key={`${number}-${documentId ?? "latest"}`} detail={query.data} userId={userId} reload={async () => { const result = await query.refetch(); return result.isError ? undefined : result.data; }} /></>;
}
