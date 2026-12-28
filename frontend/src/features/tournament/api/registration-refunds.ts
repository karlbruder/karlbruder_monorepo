import { apiFetch } from "@/lib/api-client";
import type { RegistrationRefund } from "@/features/tournament/api/schemas";

function registrationPath(tournamentId: number, number: string) {
  return `/tournaments/${tournamentId}/registrations/${encodeURIComponent(number)}`;
}

export async function cancelRegistration(userId: string, tournamentId: number, number: string) {
  const response = await apiFetch(`${registrationPath(tournamentId, number)}/cancel`, { method: "POST" }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
}

export async function getRegistrationRefund(
  userId: string, tournamentId: number, number: string, signal?: AbortSignal,
): Promise<{ refund_status: "awaiting_refund" | "completed" | null; obligations: RegistrationRefund[] }> {
  const response = await apiFetch(`${registrationPath(tournamentId, number)}/refunds`, { signal }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  return response.json();
}
