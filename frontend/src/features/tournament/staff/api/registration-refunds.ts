import { apiFetch } from "@/lib/api-client";
import type { StaffRegistrationRefund, RefundQueue } from "@/features/tournament/api/schemas";

async function request(userId: string, path: string, init: RequestInit = {}) {
  const response = await apiFetch(`${path}`, {
    ...init,
    headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  return response;
}

export async function listPendingRefunds(
  userId: string, filter: string, offset: number, signal?: AbortSignal,
): Promise<RefundQueue> {
  const params = new URLSearchParams({ limit: "20", offset: String(offset) });
  if (filter) params.set("registration_number", filter);
  const response = await request(userId, `/staff/tournaments/refunds?${params}`, { signal });
  return response.json();
}

export async function completeRegistrationRefund(
  userId: string, refund: StaffRegistrationRefund, completedAt: string,
): Promise<{ notification_result: string }> {
  const response = await request(
    userId, `/staff/tournaments/refunds/${refund.id}/complete`,
    { method: "POST", body: JSON.stringify({ completed_at: completedAt }) },
  );
  return response.json();
}
