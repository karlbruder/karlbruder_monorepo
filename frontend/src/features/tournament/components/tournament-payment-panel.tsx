import { RegistrationNotice } from "@/features/tournament/components/registration-notice";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { type TranslationKey, type AppLocale } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { PaymentProofRequestError, downloadPaymentProof, uploadPaymentProof } from "@/features/tournament/api/payment-proofs";
import { ownTournamentRegistrationsQueryKey } from "@/features/tournament/hooks/use-own-tournament-registrations";
import {
  tournamentRegistrationPaymentQueryKey,
  useTournamentRegistrationPayment,
} from "@/features/tournament/hooks/use-tournament-registration-payment";
import { validateParentalConsentFormFile } from "@/features/tournament/utils/validate-parental-consent-form-file";
import { useOpenFetchedBlob } from "@/hooks/use-open-fetched-blob";
import { captureSessionScope } from "@/lib/session-scope";
import type { OwnerRegistration, Tournament } from "@/features/tournament/api/schemas";

type Props = {
  tournament: Tournament;
  user: User;
  registrationNumber: string;
  registrationStatus: string;
  onProofSubmitted: (registration: OwnerRegistration) => void;
  onRegistrationRefresh: () => Promise<unknown>;
};

function formatMoney(
  value: string | number | null,
  locale: AppLocale,
  t: TFunction<"common">,
): string {
  if (value === null) return t("toBeConfirmed");
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(amount)
    : t("toBeConfirmed");
}

function formatDateTime(value: string | null, locale: AppLocale, t: TFunction<"common">): string {
  if (!value) return t("toBeConfirmed");
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t("toBeConfirmed");
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Etc/GMT+3",
  }).format(date);
}

function messageForProofRequest(error: unknown): TranslationKey {
  if (error instanceof PaymentProofRequestError) {
    if (error.status === 413) return "paymentProofServerSizeRejected";
    if (error.status === 415) return "paymentProofServerRejected";
    if (error.status === 422) return "paymentProofFileRejected";
    if (error.status === 409) return "paymentProofUploadFailed";
  }
  if (error instanceof Error && error.message.startsWith("presigned-upload-")) {
    return "paymentProofUploadFailed";
  }
  return "paymentProofUploadFailed";
}

export default function TournamentPaymentPanel({
  tournament,
  user,
  registrationNumber,
  registrationStatus,
  onProofSubmitted,
  onRegistrationRefresh,
}: Props) {
  const { t } = useTranslation("common");
  const { locale } = useLanguage();
  const queryClient = useQueryClient();
  const requestPending = useRef(false);
  const [fileError, setFileError] = useState<TranslationKey | null>(null);
  const [requestError, setRequestError] = useState<TranslationKey | null>(null);
  const [pending, setPending] = useState(false);
  const [replaceMode, setReplaceMode] = useState(false);
  const proofDocument = useOpenFetchedBlob();

  const { data: payment, dataUpdatedAt, error, isFetching, refetch } = useTournamentRegistrationPayment(
    tournament.id,
    registrationNumber,
    user.id,
  );

  const awaitingPayment =
    registrationStatus === "awaiting_payment" || registrationStatus === "awaiting_payment_confirmation";
  const approved = payment?.current_review?.decision === "approved";
  const rejected = payment?.current_review?.decision === "rejected";
  const needsRegistrationRefresh = (approved && awaitingPayment) || (rejected && registrationStatus === "awaiting_payment_confirmation");
  const canUpload = (awaitingPayment && !approved) || registrationStatus === "confirmed";
  const refreshRegistration = useRef(onRegistrationRefresh);
  useEffect(() => { refreshRegistration.current = onRegistrationRefresh; }, [onRegistrationRefresh]);
  useEffect(() => {
    if (needsRegistrationRefresh) void refreshRegistration.current();
  }, [needsRegistrationRefresh, dataUpdatedAt]);
  const showReplaceForm =
    canUpload && (replaceMode || !payment?.latest_payment_proof || (awaitingPayment && (rejected || registrationStatus === "awaiting_payment")));

  const invalidatePayment = async () => {
    await queryClient.invalidateQueries({
      queryKey: tournamentRegistrationPaymentQueryKey(tournament.id, registrationNumber),
    });
    await queryClient.invalidateQueries({
      queryKey: ownTournamentRegistrationsQueryKey(tournament.id),
    });
    await onRegistrationRefresh();
  };

  const openProof = (id: number) => proofDocument.open(() => downloadPaymentProof(tournament.id, registrationNumber, user.id, id));

  const submitProof = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (requestPending.current || !canUpload) return;
    const form = event.currentTarget;
    const fileInput = form.elements.namedItem("payment_proof");
    const file =
      fileInput instanceof HTMLInputElement && fileInput.files && fileInput.files.length > 0
        ? fileInput.files[0]
        : null;
    setFileError(null);
    setRequestError(null);
    if (!file) {
      setFileError("paymentProofFileRequirements");
      return;
    }
    const scope = captureSessionScope();
    const validationError = await validateParentalConsentFormFile(file);
    if (!scope.isCurrent()) return;
    if (validationError) {
      setFileError("paymentProofFileRejected");
      return;
    }

    if (requestPending.current) return;
    requestPending.current = true;
    setPending(true);
    try {
      const updatedRegistration = await uploadPaymentProof(tournament.id, registrationNumber, user.id, file);
      scope.throwIfChanged();
      onProofSubmitted(updatedRegistration);
      form.dispatchEvent(new Event("form-saved", { bubbles: true }));
      form.reset();
      setReplaceMode(false);
      await invalidatePayment();
    } catch (submitError) {
      if (scope.isCurrent()) setRequestError(messageForProofRequest(submitError));
    } finally {
      requestPending.current = false;
      setPending(false);
    }
  };

  if (isFetching && !payment) {
    return (
      <section className="registration-card" aria-labelledby="payment-panel-title">
        <p role="status">{t("loadingTournamentDetails")}</p>
      </section>
    );
  }

  if (error || !payment) {
    return (
      <section className="registration-card" aria-labelledby="payment-panel-title">
        <RegistrationNotice role="alert">
          {t(error instanceof Error && error.message === "http-404" ? "registrationUnavailableForAccount" : "unableToLoadPaymentInstructions")}
        </RegistrationNotice>
        <button type="button" onClick={() => { void refetch(); void onRegistrationRefresh(); }}>{t("retry")}</button>
      </section>
    );
  }

  const feeAmount = payment.registration_fee_amount;
  const amountReceived = payment.amount_received;

  return (
    <section className="registration-card registration-payment-panel" aria-labelledby="payment-panel-title">
      <p className="registration-eyebrow">{t("registration")}</p>
      <h2 id="payment-panel-title">{t("registrationPayment")}</h2>
      <dl className="registration-success-facts">
        {(approved || registrationStatus === "confirmed" || registrationStatus === "waitlist") && (
          <div><dt>{t("registrationPayment")}</dt><dd>{t("paymentConfirmed")}</dd></div>
        )}
        <div><dt>{t(amountReceived == null ? "registrationFee" : "amountReceived")}</dt><dd className="registration-payment-amount">{formatMoney(amountReceived ?? feeAmount, locale, t)}</dd></div>
        <div><dt>{t("paymentDeadline")}</dt><dd>{formatDateTime(payment.payment_due_at, locale, t)}</dd></div>
        {canUpload && <div><dt>{t("pixKey")}</dt><dd>{payment.payment_options.pix.pix_key ?? t("tournamentsPixKeyNotConfiguredYet")}</dd></div>}
      </dl>
      {canUpload && registrationStatus === "awaiting_payment" && payment.current_review?.decision !== "rejected" && <p className="registration-help">{t("pixTransferInstructions")}</p>}
      {awaitingPayment && canUpload && payment.current_review?.decision === "rejected" && <RegistrationNotice as="div" variant="error" role="status">
        <h3>{t("paymentProofRejected")}</h3>
        <p>{payment.current_review.rejection_reason}</p>
        <p>{t("replacementPaymentProofInstructions")}</p>
      </RegistrationNotice>}
      {registrationStatus === "waitlist" && <RegistrationNotice variant="waitlist" role="status">{t("waitlistPaymentNotice")}</RegistrationNotice>}
      {registrationStatus === "cancelled" && <RegistrationNotice role="status">{t("cancelledRegistrationProofsDisabled")}</RegistrationNotice>}

      {canUpload && !rejected && registrationStatus === "awaiting_payment_confirmation" && (
        <RegistrationNotice role="status">
          {t("paymentProofReviewNotice")}
        </RegistrationNotice>
      )}

      <div className="registration-payment-proof-summary">
        <h3>{t("proofSummary")}</h3>
        {proofDocument.failed && <p role="alert">{t("couldNotOpenProof")}</p>}
        {payment.proof_history && payment.proof_history.length > 1 && <ul>{payment.proof_history.map(proof => <li key={proof.id}>{proof.original_file_name} · {proof.review ? (proof.review.decision === "approved" ? t("approved") : t("rejected")) : t("pendingReview")}{proof.review?.rejection_reason && ` · ${proof.review.rejection_reason}`} <button type="button" onClick={() => void openProof(proof.id)}>{t("openProof")}</button></li>)}</ul>}
        {payment.latest_payment_proof ? (
          <div>
            <p>{t("latestUploadedProof")}: {payment.latest_payment_proof.original_file_name}<br />
              {t("submittedOn")} {formatDateTime(payment.latest_payment_proof.submitted_at, locale, t)}</p>
            {payment.proof_history?.length === 1 && <button type="button" onClick={() => void openProof(payment.proof_history![0].id)}>{t("openProof")}</button>}
          </div>
        ) : (
          <p>{t("noPaymentProofUploadedYet")}</p>
        )}
      </div>

      {showReplaceForm && (
        <form className="registration-payment-proof-form" aria-label={t("paymentProof")} onSubmit={submitProof}>
          {fileError && <p className="registration-field-error" role="alert">{t(fileError)}</p>}
          {requestError && <p className="registration-error-summary" role="alert">{t(requestError)}</p>}
          <div className="registration-field">
            <label htmlFor="payment_proof">{t("paymentProof")}</label>
            <input
              id="payment_proof"
              name="payment_proof"
              type="file"
              accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
              disabled={pending}
            />
            <span className="registration-help">{t("paymentProofFileRequirements")}</span>
          </div>
          <button className="registration-submit" type="submit" disabled={pending}>
            {t(pending ? "uploadingPaymentProof" : payment.latest_payment_proof && awaitingPayment ? "replacePaymentProof" : "uploadPaymentProof")}
          </button>
        </form>
      )}

      {awaitingPayment && canUpload && <p className="registration-seat-note">{t("registrationSubmissionNotice")}</p>}
      <div className="registration-payment-actions">
      {canUpload && payment.latest_payment_proof && !showReplaceForm && (
        <button type="button" className="registration-submit" onClick={() => setReplaceMode(true)}>
          {registrationStatus === "confirmed" ? t("submitAnotherProof") : t("replacePaymentProof")}
        </button>
      )}

        <button type="button" disabled={isFetching || pending} onClick={() => { void refetch(); void onRegistrationRefresh(); }}>{t("refreshStatus")}</button>
      </div>
    </section>
  );
}
