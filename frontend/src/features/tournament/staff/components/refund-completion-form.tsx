import { useTranslation } from "react-i18next";
import { useLanguage } from "@/hooks/use-language";
import { captureSessionScope } from "@/lib/session-scope";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { completeRegistrationRefund } from "@/features/tournament/staff/api/registration-refunds";
import { formatRefundAmount, formatRefundDeadline, formatRefundTime } from "@/features/tournament/utils/format-refund";
import { routes } from "@/routes";
import type { StaffRegistrationRefund } from "@/features/tournament/api/schemas";

export function RefundCompletionForm({ refund, userId, onRecorded, onClose }: {
  refund: StaffRegistrationRefund;
  userId: string;
  onRecorded: (notificationSent: boolean) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("common");
  const { locale } = useLanguage();
  const [invalidTime, setInvalidTime] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  const completion = useMutation({
    onMutate: () => captureSessionScope(),
    mutationFn: (completedAt: string) => completeRegistrationRefund(userId, refund, completedAt),
    onSuccess: (result, _completedAt, scope) => { if (scope.isCurrent()) onRecorded(result.notification_result === "sent"); },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (completion.isPending) return;
    const form = new FormData(event.currentTarget);
    if (!form.has("transferred")) return;
    const completedAt = new Date(`${form.get("completedAt")}-03:00`);
    if (!Number.isFinite(completedAt.getTime()) ||
      completedAt.getTime() < Date.parse(refund.obligated_at) || completedAt.getTime() > Date.now()) {
      setInvalidTime(true);
      return;
    }
    setInvalidTime(false);
    completion.mutate(completedAt.toISOString());
  }

  return <div className="review-columns refund-completion">
    <aside className="review-notice">{t("refundTransferInstructions")}</aside>
    <form className="review-card" onSubmit={submit}>
      <h2 ref={heading} tabIndex={-1}>{t("recordCompletedRefund")}</h2>
      <p>{refund.full_name} · {refund.tournament_name}</p>
      <dl>
        <div><dt>{t("registration")}</dt><dd>{refund.registration_number}</dd></div>
        <div><dt>{t("status")}</dt><dd>{t("cancelled")}</dd></div>
        <div><dt>{t("refundStatus")}</dt><dd>{t("awaitingRefund")}</dd></div>
        <div><dt>{t("refundAmount")}</dt><dd>{formatRefundAmount(refund.amount_owed, locale)}</dd></div>
        <div><dt>{t("refundDeadline")}</dt><dd>{formatRefundDeadline(refund.due_on, locale)}</dd></div>
        <div><dt>{t("cancellationRecordedAtUtc0300")}</dt><dd>{formatRefundTime(refund.obligated_at, locale)}</dd></div>
      </dl>
      <fieldset disabled={completion.isPending}>
        <label>{t("transferCompletedAtUtc0300")}
          <input name="completedAt" type="datetime-local" step="1" required onChange={() => setInvalidTime(false)} />
        </label>
        <label className="review-check"><input name="transferred" type="checkbox" required /> {t("refundTransferConfirmation")}</label>
        {invalidTime && <p role="alert">{t("invalidRefundTransferTime")}</p>}
        {completion.isError && <p role="alert">{t("refundRecordingFailed")}</p>}
        <button type="submit">{t(completion.isPending ? "recording" : "recordCompletedTransfer")}</button>
      </fieldset>
      <div className="refund-form-actions">
        <button type="button" disabled={completion.isPending} onClick={onClose}>{t("backToRefunds")}</button>
        <a href={routes.staffPaymentReviewHref(refund.registration_number)}>{t("viewPaymentEvidence")}</a>
      </div>
    </form>
  </div>;
}
