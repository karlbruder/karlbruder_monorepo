import { StaffActionButton } from "@/features/tournament/staff/components/staff-action-button";
import { ReviewTableRegion } from "@/features/tournament/staff/components/review-table-region";
import { useTranslation } from "react-i18next";
import { type TranslationKey } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { listPendingRefunds } from "@/features/tournament/staff/api/registration-refunds";
import { formatRefundAmount, formatRefundDeadline } from "@/features/tournament/utils/format-refund";
import { RefundCompletionForm } from "@/features/tournament/staff/components/refund-completion-form";
import type { StaffRegistrationRefund } from "@/features/tournament/api/schemas";

export function RegistrationRefundQueue({ userId }: {
  userId: string;
}) {
  const { locale } = useLanguage();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<StaffRegistrationRefund>();
  const [notice, setNotice] = useState<TranslationKey>();
  const { t } = useTranslation("common");
  const query = useQuery({
    queryKey: ["registration-refunds", userId, filter, offset],
    queryFn: ({ signal }) => listPendingRefunds(userId, filter, offset, signal),
  });

  if (selected) return <RefundCompletionForm refund={selected} userId={userId}
    onClose={() => { setSelected(undefined); void query.refetch(); }}
    onRecorded={sent => {
      setSelected(undefined);
      setNotice(sent ? "refundRecorded" : "refundRecordedEmailFailed");
      void query.refetch();
    }}
  />;

  return <>
    <p>{t("allTournamentsStaffAccess")}</p>
    {notice && <p className="review-notice" role="status">{t(notice)}</p>}
    <form className="review-search" role="search" onSubmit={event => {
      event.preventDefault();
      setFilter(search.trim());
      setOffset(0);
    }}>
      <label>{t("findExactRegistration")}<input value={search} onChange={event => setSearch(event.target.value)} maxLength={50} /></label>
      <StaffActionButton type="submit" variant="primary">{t("search")}</StaffActionButton>
      <StaffActionButton type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("refreshQueue")}</StaffActionButton>
    </form>
    {query.isPending ? <p role="status">{t("loadingRefunds")}</p> :
      query.isError ? <p role="alert">{t("couldNotLoadRefunds")}</p> :
      <>
        {query.data.items.length === 0 ? (
          <div className="operational-empty"><p>{t("noOutstandingRefunds")}</p></div>
        ) : (
          <ReviewTableRegion label={t("outstandingRefunds")}>
            <table className="review-table">
              <thead>
                <tr>
                  <th scope="col">{t("athlete")}</th>
                  <th scope="col">{t("registration")}</th>
                  <th scope="col">{t("refundDeadline")}</th>
                  <th scope="col">{t("action")}</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map(refund => (
                  <tr key={refund.id}>
                    <th scope="row">{refund.full_name}</th>
                    <td><strong>{refund.registration_number}</strong><small>{refund.tournament_name}</small></td>
                    <td><strong>{formatRefundAmount(refund.amount_owed, locale)}</strong><small>{formatRefundDeadline(refund.due_on, locale)}</small></td>
                    <td>
                      <StaffActionButton type="button" disabled={query.isFetching} onClick={() => { setNotice(undefined); setSelected(refund); }}
                        aria-label={`${t("recordCompletedRefund")} ${refund.registration_number} ${formatRefundAmount(refund.amount_owed, locale)} #${refund.id}`}>{t("recordCompletedRefund")}</StaffActionButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ReviewTableRegion>
        )}
        {(offset > 0 || offset + query.data.limit < query.data.total) &&
          <nav className="review-actions" aria-label={t("outstandingRefunds")}>
            <StaffActionButton type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - query.data.limit))}>{t("previous")}</StaffActionButton>
            <StaffActionButton type="button" disabled={offset + query.data.limit >= query.data.total} onClick={() => setOffset(offset + query.data.limit)}>{t("next")}</StaffActionButton>
          </nav>}
      </>}
  </>;
}
