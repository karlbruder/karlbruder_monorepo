import { useTranslation } from "react-i18next";
import { type AppLanguage } from "@/lib/i18n";
import { useState } from "react";
import { usePaymentReviewQueue, PaymentReviewRequestError } from "@/features/tournament/api/payment-reviews";

export function PaymentReviewQueue({ userId, language, onReview }: {
  userId: string; language: AppLanguage; onReview: (number: string, documentId: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [offset, setOffset] = useState(0);
  const query = usePaymentReviewQueue(userId, filter, offset);
  const { t } = useTranslation("common", { lng: language });
  if (query.error instanceof PaymentReviewRequestError && query.error.status === 403) return <p role="alert">{t("staffAccessRequired")}</p>;
  return <>
    <p>{t("allTournamentsStaffAccess")}</p>
    <form className="review-search" onSubmit={event => { event.preventDefault(); setFilter(search.trim()); setOffset(0); }}>
      <label>{t("findExactRegistration")}<input value={search} onChange={event => setSearch(event.target.value)} /></label>
      <button>{t("search")}</button>
      <button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("refreshQueue")}</button>
    </form>
    {query.isPending ? <p role="status">{t("loadingReviews")}</p> : query.isError ? <p role="alert">{t("couldNotLoadPaymentReviews")}</p> : <>
      <p>{t("proofsAwaitingReview")}: {query.data.total}</p>
      {query.data.items.length === 0 ? (
        <div className="operational-empty"><p>{t("noPendingPaymentProofs")}</p></div>
      ) : (
        <div className="review-table-scroll" role="region" aria-label={t("proofsAwaitingReview")} tabIndex={0}>
          <table className="review-table">
            <thead>
              <tr>
                <th scope="col">{language === "en" ? "Athlete" : "Atleta"}</th>
                <th scope="col">{language === "en" ? "Registration" : "Inscrição"}</th>
                <th scope="col">{t("submittedOn")}</th>
                <th scope="col">{language === "en" ? "Action" : "Ação"}</th>
              </tr>
            </thead>
            <tbody>
              {query.data.items.map(item => (
                <tr key={item.document_id}>
                  <th scope="row">{item.full_name}</th>
                  <td><strong>{item.registration_number}</strong><small>{item.tournament_name}</small></td>
                  <td>{new Date(item.submitted_at).toLocaleString(language)}</td>
                  <td><button onClick={() => onReview(item.registration_number, item.document_id)} aria-label={`${t("review")} ${item.registration_number}${query.data.items.filter(row => row.registration_number === item.registration_number).length > 1 ? ` #${item.document_id}` : ""}`}>{t("review")}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <nav className="review-actions" aria-label={t("proofsAwaitingReview")}>
        <button disabled={offset === 0 || query.isFetching} onClick={() => setOffset(Math.max(0, offset - 20))}>{t("previous")}</button>
        <span>{offset + (query.data.total ? 1 : 0)}–{Math.min(offset + query.data.items.length, query.data.total)} / {query.data.total}</span>
        <button disabled={offset + 20 >= query.data.total || query.isFetching} onClick={() => setOffset(offset + 20)}>{t("next")}</button>
      </nav>
    </>}
    <p>{t("paymentReviewNoSeatNotice")}</p>
  </>;
}
