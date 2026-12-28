import { apiFetch } from "@/lib/api-client";
import type { ReviewQueue, ReviewDetail, ReviewDecision, DecisionResult } from "@/features/tournament/api/schemas";

export class PaymentReviewRequestError extends Error {
  readonly status: number;
  readonly detail: unknown;
  constructor(status: number, detail?: unknown) { super(`Payment review request failed: ${status}`); this.status = status; this.detail = detail; }
}
async function request<T>(userId: string, path = "", init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(`/staff/tournaments/payment-reviews${path}`, {
    ...init, headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) {
    const body: { detail?: unknown } | null = await response.json().catch(() => null);
    throw new PaymentReviewRequestError(response.status, body?.detail);
  }
  return response.json();
}
export function listPendingPaymentProofs(userId: string, filter: string, offset: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ limit: "20", offset: String(offset) });
  if (filter) params.set("registration_number", filter);
  return request<ReviewQueue>(userId, `?${params}`, { signal });
}
export function getPaymentReview(userId: string, number: string, signal?: AbortSignal, documentId?: number) {
  const query = documentId ? `?document_id=${documentId}` : "";
  return request<ReviewDetail>(userId, `/${encodeURIComponent(number)}${query}`, { signal });
}
export function decidePaymentReview(userId: string, number: string, decision: ReviewDecision) {
  return request<DecisionResult>(userId, `/${encodeURIComponent(number)}/decisions`, { method: "POST", body: JSON.stringify(decision) });
}
export function getReviewDocument(userId: string, number: string, id: number) {
  return request<{ download_url: string }>(userId, `/${encodeURIComponent(number)}/documents/${id}/download-url`);
}
