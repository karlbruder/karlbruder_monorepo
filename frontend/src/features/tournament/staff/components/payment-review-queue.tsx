import { StaffActionButton } from "@/features/tournament/staff/components/staff-action-button";
import { ReviewTableRegion } from "@/features/tournament/staff/components/review-table-region";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { PaymentReviewRequestError } from "@/features/tournament/staff/api/payment-reviews";
import { usePaymentReviewQueue } from "@/features/tournament/staff/hooks/use-payment-reviews";
import { useLanguage } from "@/hooks/use-language";

export function PaymentReviewQueue({ userId, onReview }: {
  userId: string; onReview: (number: string, documentId: number) => void;
}) {
  const { locale } = useLanguage();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [offset, setOffset] = useState(0);
  const query = usePaymentReviewQueue(userId, filter, offset);
  const { t } = useTranslation("common");
  if (query.error instanceof PaymentReviewRequestError && query.error.status === 403) return <p role="alert">{t("staffAccessRequired")}</p>;
  return <>
    <p>{t("allTournamentsStaffAccess")}</p>
    <form className="review-search" role="search" onSubmit={event => { event.preventDefault(); setFilter(search.trim()); setOffset(0); }}>
      <label>{t("findExactRegistration")}<input value={search} onChange={event => setSearch(event.target.value)} /></label>
      <StaffActionButton type="submit" variant="primary">{t("search")}</StaffActionButton>
      <StaffActionButton type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("refreshQueue")}</StaffActionButton>
    </form>
    {query.isPending ? <p role="status">{t("loadingReviews")}</p> : query.isError ? <p role="alert">{t("couldNotLoadPaymentReviews")}</p> : <>
      <p>{t("proofsAwaitingReview")}: {query.data.total}</p>
      {query.data.items.length === 0 ? (
        <div className="operational-empty"><p>{t("noPendingPaymentProofs")}</p></div>
      ) : (
        <ReviewTableRegion label={t("proofsAwaitingReview")}>
          <table className="review-table">
            <thead>
              <tr>
                <th scope="col">{t("athlete")}</th>
                <th scope="col">{t("registration")}</th>
                <th scope="col">{t("submittedOn")}</th>
                <th scope="col">{t("action")}</th>
              </tr>
            </thead>
            <tbody>
              {query.data.items.map(item => (
                <tr key={item.document_id}>
                  <th scope="row">{item.full_name}</th>
                  <td><strong>{item.registration_number}</strong><small>{item.tournament_name}</small></td>
                  <td>{new Date(item.submitted_at).toLocaleString(locale)}</td>
                  <td><StaffActionButton onClick={() => onReview(item.registration_number, item.document_id)} aria-label={`${t("review")} ${item.registration_number}${query.data.items.filter(row => row.registration_number === item.registration_number).length > 1 ? ` #${item.document_id}` : ""}`}>{t("review")}</StaffActionButton></td>
                </tr>
              ))}
            </tbody>
          </table>
        </ReviewTableRegion>
      )}
      <nav className="review-actions" aria-label={t("proofsAwaitingReview")}>
        <StaffActionButton disabled={offset === 0 || query.isFetching} onClick={() => setOffset(Math.max(0, offset - 20))}>{t("previous")}</StaffActionButton>
        <span>{offset + (query.data.total ? 1 : 0)}–{Math.min(offset + query.data.items.length, query.data.total)} / {query.data.total}</span>
        <StaffActionButton disabled={offset + 20 >= query.data.total || query.isFetching} onClick={() => setOffset(offset + 20)}>{t("next")}</StaffActionButton>
      </nav>
    </>}
    <p>{t("paymentReviewNoSeatNotice")}</p>
  </>;
}
