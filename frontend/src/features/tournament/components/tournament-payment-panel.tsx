import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import {
  PaymentProofRequestError,
  downloadPaymentProof,
  uploadPaymentProof,
} from "@/features/tournament/api/tournaments";
import type { OwnerRegistration, Tournament } from "@/features/tournament/api/tournaments";
import { ownTournamentRegistrationsQueryKey } from "@/features/tournament/api/use-own-tournament-registrations";
import {
  tournamentRegistrationPaymentQueryKey,
  useTournamentRegistrationPayment,
} from "@/features/tournament/api/use-tournament-registration-payment";
import { validateParentalConsentFormFile } from "@/features/tournament/utils/validate-parental-consent-form-file";
import { appCopy } from "@/utils/app-copy";
import type { AppCopyKey, AppLanguage } from "@/utils/app-copy";
import { captureSessionScope } from "@/lib/session-scope";

type Props = {
  tournament: Tournament;
  user: User;
  registrationNumber: string;
  registrationStatus: string;
  onProofSubmitted: (registration: OwnerRegistration) => void;
  onRegistrationRefresh: () => Promise<unknown>;
  language?: AppLanguage;
};

function formatMoney(
  value: string | number | null,
  language: AppLanguage,
): string {
  if (value === null) return appCopy(language, "A confirmar");
  const amount = Number(value);
  const locale = language === "pt" ? "pt-BR" : "en-US";
  return Number.isFinite(amount)
    ? new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(amount)
    : appCopy(language, "A confirmar");
}

function formatDateTime(value: string | null, language: AppLanguage): string {
  if (!value) return appCopy(language, "A confirmar");
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return appCopy(language, "A confirmar");
  const locale = language === "pt" ? "pt-BR" : "en-US";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Etc/GMT+3",
  }).format(date);
}

function messageForProofRequest(error: unknown): AppCopyKey {
  if (error instanceof PaymentProofRequestError) {
    if (error.status === 413) return "O servidor recusou o comprovante por tamanho. Use um arquivo de até 10 MB.";
    if (error.status === 415) return "O servidor recusou o comprovante. Envie PDF, JPEG ou PNG de até 10 MB.";
    if (error.status === 422) return "Este arquivo não foi aceito. Escolha PDF, JPEG ou PNG de até 10 MB.";
    if (error.status === 409) return "Não foi possível enviar o comprovante agora. Tente novamente mais tarde.";
  }
  if (error instanceof Error && error.message.startsWith("presigned-upload-")) {
    return "Não foi possível enviar o comprovante agora. Tente novamente mais tarde.";
  }
  return "Não foi possível enviar o comprovante agora. Tente novamente mais tarde.";
}

export default function TournamentPaymentPanel({
  tournament,
  user,
  registrationNumber,
  registrationStatus,
  onProofSubmitted,
  onRegistrationRefresh,
  language = "pt",
}: Props) {
  const t = (key: AppCopyKey) => appCopy(language, key);
  const queryClient = useQueryClient();
  const requestPending = useRef(false);
  const [fileError, setFileError] = useState<AppCopyKey | null>(null);
  const [requestError, setRequestError] = useState<AppCopyKey | null>(null);
  const [pending, setPending] = useState(false);
  const [replaceMode, setReplaceMode] = useState(false);
  const [openError, setOpenError] = useState(false);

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

  const openProof = async (id: number) => {
    const tab = window.open("", "_blank");
    if (!tab) { setOpenError(true); return; }
    const scope = captureSessionScope();
    let objectUrl: string | null = null;
    try {
      const file = await downloadPaymentProof(tournament.id, registrationNumber, user.id, id);
      scope.throwIfChanged();
      objectUrl = URL.createObjectURL(file);
      const url = objectUrl;
      tab.location.replace(url);
      const release = window.setInterval(() => {
        if (!tab.closed) return;
        window.clearInterval(release);
        URL.revokeObjectURL(url);
      }, 1000);
      setOpenError(false);
    } catch {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      tab.close();
      if (scope.isCurrent()) setOpenError(true);
    }
  };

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
      setFileError("Escolha PDF, JPEG ou PNG de até 10 MB.");
      return;
    }
    const scope = captureSessionScope();
    const validationError = await validateParentalConsentFormFile(file);
    if (!scope.isCurrent()) return;
    if (validationError) {
      setFileError("Este arquivo não foi aceito. Escolha PDF, JPEG ou PNG de até 10 MB.");
      return;
    }

    if (requestPending.current) return;
    requestPending.current = true;
    setPending(true);
    try {
      const updatedRegistration = await uploadPaymentProof(tournament.id, registrationNumber, user.id, file);
      scope.throwIfChanged();
      onProofSubmitted(updatedRegistration);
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
        <p role="status">{t("Carregando informações do torneio...")}</p>
      </section>
    );
  }

  if (error || !payment) {
    return (
      <section className="registration-card" aria-labelledby="payment-panel-title">
        <p className="registration-notice" role="alert">
          {t(error instanceof Error && error.message === "http-404" ? "Inscrição não encontrada ou sem acesso para esta conta." : "Não foi possível carregar as instruções de pagamento. Tente novamente.")}
        </p>
        <button type="button" onClick={() => { void refetch(); void onRegistrationRefresh(); }}>{t("Tentar novamente")}</button>
      </section>
    );
  }

  const feeAmount = payment.registration_fee_amount;
  const amountReceived = payment.amount_received;

  return (
    <section className="registration-card registration-payment-panel" aria-labelledby="payment-panel-title">
      <p className="registration-eyebrow">{t("Inscrição")}</p>
      <h2 id="payment-panel-title">{t("Pagamento da inscrição")}</h2>
      <dl className="registration-success-facts">
        {(approved || registrationStatus === "confirmed" || registrationStatus === "waitlist") && (
          <div><dt>{t("Pagamento da inscrição")}</dt><dd>{t("Pagamento confirmado")}</dd></div>
        )}
        <div><dt>{t(amountReceived == null ? "Valor da inscrição" : "Valor recebido")}</dt><dd className="registration-payment-amount">{formatMoney(amountReceived ?? feeAmount, language)}</dd></div>
        <div><dt>{t("Prazo para pagamento")}</dt><dd>{formatDateTime(payment.payment_due_at, language)}</dd></div>
        {canUpload && <div><dt>{t("Chave Pix")}</dt><dd>{payment.payment_options.pix.pix_key ?? t("A chave Pix deste torneio ainda não foi configurada.")}</dd></div>}
      </dl>
      {canUpload && registrationStatus === "awaiting_payment" && payment.current_review?.decision !== "rejected" && <p className="registration-help">{t("Faça o Pix fora da plataforma e envie o comprovante abaixo. Enviar o arquivo não transfere dinheiro nem reserva vaga.")}</p>}
      {awaitingPayment && canUpload && payment.current_review?.decision === "rejected" && <div className="registration-notice registration-notice-error" role="status">
        <h3>{t("Comprovante rejeitado")}</h3>
        <p>{payment.current_review.rejection_reason}</p>
        <p>{t("Sua inscrição não foi cancelada. Envie um novo comprovante para análise. Nenhuma vaga está reservada.")}</p>
      </div>}
      {registrationStatus === "waitlist" && <p className="registration-notice registration-notice-waitlist" role="status">{t("Seu pagamento foi aprovado, mas você não tem uma vaga confirmada. Não pague novamente. A equipe escolhe e confirma participantes da lista de espera. Não há promoção automática.")}</p>}
      {registrationStatus === "cancelled" && <p className="registration-notice" role="status">{t("Esta inscrição está cancelada e não permite envio de comprovantes.")}</p>}

      {canUpload && !rejected && registrationStatus === "awaiting_payment_confirmation" && (
        <p className="registration-notice" role="status">
          {t("Recebemos seu comprovante. Nossa equipe confere o pagamento manualmente. Essa conferência pode levar de 1 a 2 dias úteis. Nenhuma vaga foi reservada.")}
        </p>
      )}

      <div className="registration-payment-proof-summary">
        <h3>{t("Resumo do comprovante")}</h3>
        {openError && <p role="alert">{language === "en" ? "Could not open the proof." : "Não foi possível abrir o comprovante."}</p>}
        {payment.proof_history && payment.proof_history.length > 1 && <ul>{payment.proof_history.map(proof => <li key={proof.id}>{proof.original_file_name} · {proof.review ? (proof.review.decision === "approved" ? (language === "en" ? "Approved" : "Aprovado") : (language === "en" ? "Rejected" : "Rejeitado")) : (language === "en" ? "Pending review" : "Em análise")}{proof.review?.rejection_reason && ` · ${proof.review.rejection_reason}`} <button type="button" onClick={() => void openProof(proof.id)}>{language === "en" ? "Open proof" : "Abrir comprovante"}</button></li>)}</ul>}
        {payment.latest_payment_proof ? (
          <p>
            {t("Último comprovante enviado")}: {payment.latest_payment_proof.original_file_name}
            <br />
            {t("Enviado em")} {formatDateTime(payment.latest_payment_proof.submitted_at, language)}
            {payment.proof_history?.length === 1 && <> <button type="button" onClick={() => void openProof(payment.proof_history![0].id)}>{language === "en" ? "Open proof" : "Abrir comprovante"}</button></>}
          </p>
        ) : (
          <p>{t("Nenhum comprovante enviado ainda.")}</p>
        )}
      </div>

      {canUpload && payment.latest_payment_proof && !showReplaceForm && (
        <button type="button" className="registration-submit" onClick={() => setReplaceMode(true)}>
          {registrationStatus === "confirmed" ? (language === "en" ? "Submit another proof" : "Enviar outro comprovante") : t("Substituir comprovante")}
        </button>
      )}

      {showReplaceForm && (
        <form className="registration-payment-proof-form" aria-label={t("Comprovante de pagamento")} onSubmit={submitProof}>
          {fileError && <p className="registration-field-error" role="alert">{t(fileError)}</p>}
          {requestError && <p className="registration-error-summary" role="alert">{t(requestError)}</p>}
          <div className="registration-field">
            <label htmlFor="payment_proof">{t("Comprovante de pagamento")}</label>
            <input
              id="payment_proof"
              name="payment_proof"
              type="file"
              accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
              disabled={pending}
            />
            <span className="registration-help">{t("Escolha PDF, JPEG ou PNG de até 10 MB.")}</span>
          </div>
          <button className="registration-submit" type="submit" disabled={pending}>
            {t(pending ? "Enviando comprovante..." : payment.latest_payment_proof && awaitingPayment ? "Substituir comprovante" : "Enviar comprovante")}
          </button>
        </form>
      )}

      {awaitingPayment && canUpload && <p className="registration-seat-note">{t("O envio da inscrição não confirma uma vaga. A equipe analisará o pagamento e a disponibilidade depois.")}</p>}
      <button type="button" className="registration-submit" disabled={isFetching || pending} onClick={() => { void refetch(); void onRegistrationRefresh(); }}>{t("Atualizar situação")}</button>
    </section>
  );
}
