import { useTranslation } from "react-i18next";
import { type AppLanguage } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { getRegistrationRefund } from "@/features/tournament/api/registration-refunds";
import { formatRefundAmount, formatRefundDeadline, formatRefundTime } from "@/features/tournament/utils/format-refund";

export function RegistrationRefundStatus({ userId, tournamentId, number, language }: {
  userId: string; tournamentId: number; number: string; language: AppLanguage;
}) {
  const { t } = useTranslation("common", { lng: language });
  const query = useQuery({
    queryKey: ["tournaments", tournamentId, "registrations", number, "refund", userId],
    queryFn: ({ signal }) => getRegistrationRefund(userId, tournamentId, number, signal),
  });
  const refunds = query.data?.obligations;
  return <section className="registration-card">
    <h2>{t("refund")}</h2>
    {query.isPending ? <p role="status">{t("loadingRefund")}</p> :
      query.isError ? <p role="alert">{t("couldNotLoadRefund")} <button type="button" onClick={() => void query.refetch()}>{t("retry")}</button></p> :
      !refunds?.length ? <p role="status">{t("noRefundRecordedRegistration")}</p> :
      <>
      {refunds.length > 1 && <p>{t(query.data?.refund_status === "completed" ? "refundCompleted" : "awaitingRefund")}</p>}
      {refunds.map(refund =>
      <dl className="registration-status-facts" key={refund.id}>
        <div><dt>{t("refundStatus")}</dt><dd><span className={`registration-status ${refund.refund_status === "completed" ? "registration-status-confirmed" : "registration-status-awaiting_payment"}`}>{t(refund.refund_status === "completed" ? "refundCompleted" : "awaitingRefund")}</span></dd></div>
        <div><dt>{t("refundAmount")}</dt><dd>{formatRefundAmount(refund.amount_owed, language)}</dd></div>
        <div><dt>{t("refundDeadline")}</dt><dd>{formatRefundDeadline(refund.due_on, language)}</dd></div>
        {refund.completed_at && <div><dt>{t("transferCompletedAtUtc0300")}</dt><dd>{formatRefundTime(refund.completed_at, language)}</dd></div>}
      </dl>)}
      </>}
  </section>;
}
