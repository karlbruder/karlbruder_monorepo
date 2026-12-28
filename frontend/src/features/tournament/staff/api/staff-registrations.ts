import { apiFetch } from "@/lib/api-client";
import type { StaffRegistrationSummary, StaffRegistrationTotals, RegistrationSummary } from "@/features/tournament/api/schemas";

export async function getStaffRegistrationTotals(userId: string, tournamentId: number | string, signal?: AbortSignal): Promise<StaffRegistrationTotals> {
  const response = await apiFetch(`/staff/tournaments/${encodeURIComponent(tournamentId)}/registration-totals`, { signal }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  return response.json();
}

export async function listStaffRegistrations(userId: string, tournamentId: number | string, signal?: AbortSignal): Promise<StaffRegistrationSummary[]> {
  const response = await apiFetch(`/staff/tournaments/${encodeURIComponent(tournamentId)}/registrations`, { signal }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  return response.json();
}

export async function getRegistrationSummary(userId: string, tournamentId: string, signal?: AbortSignal): Promise<RegistrationSummary> {
  const response = await apiFetch(`/staff/tournaments/${encodeURIComponent(tournamentId)}/registration-summary`, { signal }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error("Could not load registration summary");
  return response.json();
}
