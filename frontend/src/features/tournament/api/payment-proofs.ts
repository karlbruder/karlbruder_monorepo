import { apiFetch } from "@/lib/api-client";
import { captureSessionScope } from "@/lib/session-scope";
import { isOwnerRegistration, type OwnerRegistration } from "@/features/tournament/api/registrations";
import { uploadFileToPresignedUrl, type PresignedUploadUrl } from "@/features/tournament/api/presigned-upload";

export type PaymentProofSummary = {
  original_file_name: string;
  content_type: string;
  size_bytes: number;
  submitted_at: string;
};

export type RegistrationPaymentInstructions = {
  registration_number: string;
  registration_fee_amount: string | number | null;
  amount_received?: string | number | null;
  payment_due_at: string | null;
  payment_options: {
    pix: {
      pix_key: string | null;
    };
  };
  latest_payment_proof: PaymentProofSummary | null;
  proof_history?: (PaymentProofSummary & { id: number; review: { decision: "approved" | "rejected"; rejection_reason: string | null } | null })[];
  current_review?: { document_id: number; decision: "approved" | "rejected"; rejection_reason: string | null; reviewed_at: string } | null;
};

export type PaymentProofUploadUrl = PresignedUploadUrl;

export class PaymentProofRequestError extends Error {
  readonly status: number;
  readonly detail: string | null;

  constructor(status: number, detail: string | null) {
    super(`Payment proof request failed with HTTP ${status}`);
    this.status = status;
    this.detail = detail;
  }
}

function isCurrentReview(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value !== "object") return false;
  const review = value as Record<string, unknown>;
  return typeof review.document_id === "number" && Number.isSafeInteger(review.document_id) && review.document_id > 0
    && (review.decision === "approved" || review.decision === "rejected")
    && typeof review.reviewed_at === "string"
    && (review.decision === "rejected"
      ? typeof review.rejection_reason === "string" && review.rejection_reason.trim().length > 0
      : review.rejection_reason === null);
}

function isPaymentInstructions(value: unknown): value is RegistrationPaymentInstructions {
  if (value === null || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const paymentOptions = record.payment_options;
  if (paymentOptions === null || typeof paymentOptions !== "object") return false;
  const pix = (paymentOptions as Record<string, unknown>).pix;
  if (pix === null || typeof pix !== "object") return false;
  const pixKey = (pix as Record<string, unknown>).pix_key;
  return (
    typeof record.registration_number === "string" &&
    isCurrentReview(record.current_review) &&
    (record.amount_received == null ||
      typeof record.amount_received === "string" ||
      typeof record.amount_received === "number") &&
    (record.registration_fee_amount === null ||
      typeof record.registration_fee_amount === "string" ||
      typeof record.registration_fee_amount === "number") &&
    (record.payment_due_at === null || typeof record.payment_due_at === "string") &&
    (pixKey === null || typeof pixKey === "string") &&
    (record.latest_payment_proof === null ||
      (typeof record.latest_payment_proof === "object" &&
        record.latest_payment_proof !== null &&
        typeof (record.latest_payment_proof as Record<string, unknown>).original_file_name === "string"))
  );
}

export async function getPaymentInstructions(
  tournamentId: number,
  registrationNumber: string,
  userId: string,
  signal?: AbortSignal,
): Promise<RegistrationPaymentInstructions> {
  const response = await apiFetch(
    `/tournaments/${tournamentId}/registrations/${encodeURIComponent(registrationNumber)}/payment`,
    { signal }, { authentication: "required", expectedAccountId: userId },
  );
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || !isPaymentInstructions(body) || body.registration_number !== registrationNumber) {
    throw new Error(`http-${response.status}`);
  }
  return body;
}

export async function requestPaymentProofUploadUrl(
  tournamentId: number,
  registrationNumber: string,
  userId: string,
  originalFileName: string,
): Promise<PaymentProofUploadUrl> {
  const response = await apiFetch(
    `/tournaments/${tournamentId}/registrations/${encodeURIComponent(registrationNumber)}/payment-proof/upload-url`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ original_file_name: originalFileName }),
    }, { authentication: "required", expectedAccountId: userId },
  );
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || !body || typeof body !== "object") {
    throw new Error(`http-${response.status}`);
  }
  const record = body as Record<string, unknown>;
  if (
    typeof record.storage_key !== "string" ||
    typeof record.upload_url !== "string" ||
    typeof record.expires_in_seconds !== "number" ||
    !record.required_headers ||
    typeof record.required_headers !== "object"
  ) {
    throw new Error("invalid-payment-proof-upload-url");
  }
  return body as PaymentProofUploadUrl;
}

export async function submitPaymentProof(
  tournamentId: number,
  registrationNumber: string,
  userId: string,
  payload: { storage_key: string; original_file_name: string },
): Promise<OwnerRegistration> {
  const response = await apiFetch(
    `/tournaments/${tournamentId}/registrations/${encodeURIComponent(registrationNumber)}/payment-proof`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }, { authentication: "required", expectedAccountId: userId },
  );
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = body && typeof body === "object" && "detail" in body && typeof body.detail === "string"
      ? body.detail
      : null;
    throw new PaymentProofRequestError(response.status, detail);
  }
  if (!isOwnerRegistration(body)) {
    throw new Error("invalid-payment-proof-submit-response");
  }
  return body;
}

export async function uploadPaymentProof(tournamentId: number, registrationNumber: string, userId: string, file: File) {
  const scope = captureSessionScope();
  const upload = await requestPaymentProofUploadUrl(tournamentId, registrationNumber, userId, file.name);
  scope.throwIfChanged();
  await uploadFileToPresignedUrl(upload.upload_url, file, upload.required_headers);
  scope.throwIfChanged();
  return submitPaymentProof(tournamentId, registrationNumber, userId, {
    storage_key: upload.storage_key, original_file_name: file.name,
  });
}

export async function downloadPaymentProof(tournamentId: number, number: string, userId: string, documentId: number): Promise<Blob> {
  const scope = captureSessionScope();
  const response = await apiFetch(`/tournaments/${tournamentId}/registrations/${encodeURIComponent(number)}/payment-proof?document_id=${documentId}`, {}, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  const body = await response.json();
  if (typeof body?.download_url !== "string" || !["application/pdf", "image/jpeg", "image/png"].includes(body?.content_type)) throw new Error("invalid-payment-proof-url");
  const url = new URL(body.download_url);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("invalid-payment-proof-url");
  scope.throwIfChanged();
  const download = await fetch(url.href, { credentials: "omit", signal: scope.signal });
  if (!download.ok) throw new Error(`payment-proof-download-${download.status}`);
  const file = new Blob([await download.arrayBuffer()], { type: body.content_type });
  scope.throwIfChanged();
  if (!file.size) throw new Error("invalid-payment-proof-file");
  return file;
}
