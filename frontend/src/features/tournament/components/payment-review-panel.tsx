import { useTranslation } from "react-i18next";
import { type TranslationKey, type AppLanguage } from "@/lib/i18n";
import { captureSessionScope } from "@/lib/session-scope";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { decidePaymentReview, getReviewDocument, PaymentReviewRequestError, usePaymentReview, type ReviewDetail, type ReviewDecision } from "@/features/tournament/api/payment-reviews";

function ReviewDocument({ userId, number, document, language }: {
  userId: string; number: string; document: ReviewDetail["documents"][number]; language: AppLanguage;
}) {
  const { t } = useTranslation("common", { lng: language });
  const link = useMutation({ mutationFn: () => getReviewDocument(userId, number, document.id) });
  return <li>
    <strong>{document.original_file_name}</strong> · #{document.id}
    <p>{document.content_type} · {Math.ceil(document.size_bytes / 1024)} KB · {new Date(document.submitted_at).toLocaleString(language)}</p>
    <button disabled={link.isPending} onClick={() => link.mutate()}>{t(link.isPending ? "preparingLink" : link.data ? "renewLink" : "openDocument")}</button>
    {link.isError && <p role="alert">{t(link.error instanceof PaymentReviewRequestError && link.error.status === 403 ? "staffAccessRequired" : "couldNotOpenDocument")}</p>}
    {link.data && !link.isError && !link.isPending && <a data-sentry-block href={link.data.download_url} target="_blank" rel="noopener noreferrer">{t("viewDocument")} · {document.original_file_name}</a>}
  </li>;
}

export function PaymentReviewPanel({ userId, number, language, documentId }: {
  userId: string; number: string; language: AppLanguage; documentId?: number;
}) {
  const query = usePaymentReview(userId, number, documentId);
  const { t } = useTranslation("common", { lng: language });
  if (query.isPending) return <p role="status">{t("loadingReviews")}</p>;
  if (query.isError && (!query.data || (query.error instanceof PaymentReviewRequestError && [403, 404].includes(query.error.status)))) return <>
    <p role="alert">{t(query.error instanceof PaymentReviewRequestError && query.error.status === 403 ? "staffAccessRequired" : query.error instanceof PaymentReviewRequestError && query.error.status === 404 ? "reviewNotFound" : "couldNotLoadPaymentReviews")}</p>
    <button onClick={() => void query.refetch()}>{t("retry")}</button>
  </>;
  if (!query.data) return null;
  return <>{query.isError && <p role="alert">{t("couldNotLoadPaymentReviews")}</p>}<ReviewForm key={`${number}-${documentId ?? "latest"}`} detail={query.data} userId={userId} language={language} reload={async () => { const result = await query.refetch(); return result.isError ? undefined : result.data; }} /></>;
}

function ReviewForm({ detail, userId, language, reload }: {
  detail: ReviewDetail; userId: string; language: AppLanguage; reload: () => Promise<ReviewDetail | undefined>;
}) {
  const { t } = useTranslation("common", { lng: language });
  const client = useQueryClient();
  const [documentId, setDocumentId] = useState(detail.latest_document_id);
  const [amount, setAmount] = useState("");
  const [received, setReceived] = useState(false);
  const [requirements, setRequirements] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<TranslationKey | null>(null);
  const [stale, setStale] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshed, setRefreshed] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const mutation = useMutation({
    onMutate: () => captureSessionScope(),
    mutationFn: (payload: ReviewDecision) => decidePaymentReview(userId, detail.registration.registration_number, payload),
    onSuccess: (_result, _payload, scope) => {
      if (!scope?.isCurrent()) return;
      void client.invalidateQueries({ queryKey: ["payment-reviews"] });
      void client.invalidateQueries({ queryKey: ["tournaments", detail.registration.tournament_id] });
    },
    onError: (failure, _payload, scope) => {
      if (!scope?.isCurrent()) return;
      if (failure instanceof PaymentReviewRequestError && failure.status === 409) setStale(true);
      else setError("couldNotRecordReviewCheckDetails");
    },
  });
  const r = detail.registration;
  const forbidden = mutation.error instanceof PaymentReviewRequestError && mutation.error.status === 403;
  const changed = stale || documentId !== detail.latest_document_id;
  const cancelled = r.registration_status === "cancelled";
  const additional = ["confirmed", "waitlist"].includes(r.registration_status);
  const reviewable = (r.registration_status === "awaiting_payment_confirmation" || cancelled ||
    additional) && documentId !== null && !detail.reviews.some(review => review.document_id === documentId);
  const busy = mutation.isPending || refreshing;
  const yes = (value: boolean) => t(value ? "yes" : "no");
  const fact = (label: TranslationKey, value: string | number | null) => <div><dt>{t(label)}</dt><dd>{value ?? t("notProvided")}</dd></div>;
  const money = (value: string | number | null) => value === null ? t("toBeConfirmed") : new Intl.NumberFormat(language, { style: "currency", currency: "BRL" }).format(Number(value));
  async function refresh() {
    setRefreshing(true);
    const current = await reload();
    setRefreshing(false);
    if (current) {
      setDocumentId(current.latest_document_id); setStale(false); setReceived(false); setRequirements(false); setError(null); setRefreshed(true);
    }
  }
  function submit(decision: "approved" | "rejected") {
    if (busy || changed || !reviewable || documentId === null) return;
    setError(null); setRefreshed(false);
    if (decision === "approved") {
      const normalized = amount.trim().replace(",", ".");
      if (!/^\d{1,10}(\.\d{1,2})?$/.test(normalized) || Number(normalized) > 9999999999.99) { setError("enterValidNonnegativeAmountWithUp"); return; }
      if (!received || (!cancelled && !requirements)) { setError("paymentApprovalChecksRequired"); return; }
      mutation.mutate({ document_id: documentId, decision, amount_received: normalized, requirements_checked: true });
    } else {
      if (!reason.trim()) { setError("enterRejectionReason"); return; }
      mutation.mutate({ document_id: documentId, decision, rejection_reason: reason.trim() });
    }
  }
  if (forbidden) return <p role="alert">{t("staffAccessRequired")}</p>;
  return <>
    <h2>{r.full_name}</h2><p>{r.registration_number} · {detail.tournament_name}</p>
    {mutation.data && <section role="status" className="review-notice">
      <h2>{t("reviewRecorded")}</h2>
      <p>{additional ? (language === "en" ? "The registration status remains unchanged." : "A situação da inscrição permanece inalterada.") : t(mutation.data.registration_status === "cancelled" ? "registrationRemainsCancelled" : mutation.data.registration_status === "confirmed" ? "participationConfirmed" : mutation.data.registration_status === "waitlist" ? "paymentApprovedWaitlisted" : "proofRejectedAwaitingNewSubmission")}</p>
      {mutation.data.notification_result === "sent" && <p>{t("emailSent")}</p>}
      {!["sent", "not_required"].includes(mutation.data.notification_result) && <p>{t("reviewRecordedEmailFailed")}</p>}
    </section>}
    <div className="review-columns"><div>
      <section className="review-card"><h2>{language === "en" ? "Selected proof" : "Comprovante selecionado"}</h2>
        <ul className="review-documents">{detail.documents.filter(doc => doc.id === detail.latest_document_id).map(doc => <ReviewDocument key={doc.id} userId={userId} number={r.registration_number} document={doc} language={language} />)}</ul>
        {!detail.latest_document_id && <p>{t("noDocumentAvailable")}</p>}
        <h3>{t("parentalConsentForm")}</h3>
        <ul className="review-documents">{detail.documents.filter(doc => doc.document_type === "parental_consent_form").map(doc => <ReviewDocument key={doc.id} userId={userId} number={r.registration_number} document={doc} language={language} />)}</ul>
        <details><summary>{t("documentHistory")}</summary><ul className="review-documents">{detail.documents.filter(doc => doc.document_type === "payment_proof" && doc.id !== detail.latest_document_id).map(doc => <ReviewDocument key={doc.id} userId={userId} number={r.registration_number} document={doc} language={language} />)}</ul></details>
      </section>
      <section className="review-card"><h2>{t("detailsEligibility")}</h2><dl>
        {fact("fullName", r.full_name)}{fact("dateOfBirth", r.birth_date)}{fact("team", r.school_or_team_name)}{fact("responsibleInstructorOptional", r.instructor_name)}
        {fact("hemaExperience", r.hema_experience_description)}{fact("startingYear", r.hema_started_year)}{fact("previousTournaments", r.previous_tournament_count)}{fact("categorySpecialCase", r.category_or_eligibility_note)}
        {fact("requiredEquipment", detail.equipment_requirements)}{fact("declaresRequiredEquipment", yes(r.declares_has_required_equipment))}{fact("declaresPhysicalFitness", yes(r.declares_physically_fit))}{fact("acceptedTournamentRules", yes(r.accepts_rules))}
      </dl><p>{t("participationDocumentationReviewNotice")}</p>
        <details><summary>{t("restrictedDetails")}</summary><dl>{fact("identityDocument", `${r.identity_document_type}: ${r.identity_document_number}`)}{fact("safetyNote", r.staff_safety_note)}</dl></details>
      </section>
      <section className="review-card"><h2>{t("proofReviewHistory")}</h2><ul>{detail.reviews.map(review => <li key={review.id}>
        {t(review.decision === "approved" ? "approved" : "rejected")} · {t("reviewedDocument")} #{review.document_id} · {new Date(review.reviewed_at).toLocaleString(language)}
        <p>{t("reviewer")}: {review.reviewed_by_user_id}</p>{review.rejection_reason && <p>{review.rejection_reason}</p>}
      </li>)}</ul></section>
    </div><aside className="review-card"><h2>{t("paymentReview")}</h2><dl>
      {fact("registrationFee", money(detail.registration_fee_amount))}{fact("paymentDeadline", detail.payment_due_at ? new Date(detail.payment_due_at).toLocaleString(language) : null)}
      {fact("occupiedSeats", detail.confirmed_count)}{fact("capacity", detail.competitor_capacity ?? t("unlimited"))}
    </dl>{additional ? <p>{language === "en" ? "This review does not change participation or assign a seat." : "Esta análise não altera a participação nem atribui vaga."}</p> : cancelled ? <p>{t("cancelledAfterReview")}</p> : <p>{t("capacityWillCheckedWhenSaving")}</p>}
      {!additional && !cancelled && detail.consumes_capacity !== false && detail.competitor_capacity !== null && detail.confirmed_count >= detail.competitor_capacity && <p className="review-notice">{t("noPlaceAvailableApprovalAddsWaitlist")}</p>}
      {detail.payment_due_at && Date.parse(detail.payment_due_at) < openedAt && <p>{t("deadlinePassedStaffCanStillReview")}</p>}
      {changed && !mutation.data && <p role="alert">{t("paymentReviewStaleNotice")}</p>}
      {!mutation.data && <button disabled={busy} onClick={() => void refresh()}>{t("refreshReview")}</button>}
      {refreshed && <p role="status">{t("reviewRefreshedCheckProof")}</p>}
      {!mutation.data && (reviewable ? <fieldset disabled={busy || changed}>
        <legend>{t("reviewedDocument")} #{documentId}</legend>
        <label>{t("amountReceivedBrl")}<input inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} /></label>
        <p>{t("actualPaymentAmountInstructions")}</p>
        <label className="review-check"><input type="checkbox" checked={received} onChange={event => setReceived(event.target.checked)} />{t("iCheckedReceiptPaymentAmount")}</label>
        {!cancelled && <label className="review-check"><input type="checkbox" checked={requirements} onChange={event => setRequirements(event.target.checked)} />{t("participationReviewAcknowledgement")}</label>}
        <button onClick={() => submit("approved")}>{t("approvePayment")}</button>
        <label>{t("rejectionReason")}<textarea value={reason} onChange={event => setReason(event.target.value)} /></label>
        {!cancelled && <p>{t("rejectionReasonDeliveryNotice")}</p>}
        <button className="review-reject" onClick={() => submit("rejected")}>{t(cancelled || additional ? "rejectProof" : "rejectProofRequestNewUpload")}</button>
      </fieldset> : <p>{t("evidenceAlreadyDecidedNotUnderReview")}</p>)}
      {busy && <p role="status">{t(refreshing ? "loadingReviews" : "recordingReview")}</p>}{error && <p role="alert">{t(error)}</p>}
    </aside></div>
  </>;
}
