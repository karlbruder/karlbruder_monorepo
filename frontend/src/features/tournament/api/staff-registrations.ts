import { apiFetch } from "@/lib/api-client";
import type { StaffRegistrationSummary, StaffRegistrationTotals, PersonalRegistrationSummary, RegistrationSummary } from "@/features/tournament/api/schemas";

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

export async function listPersonalRegistrations(userId: string, signal?: AbortSignal): Promise<PersonalRegistrationSummary[]> {
  const response = await apiFetch("/tournaments/registrations", { signal }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  const body: unknown = await response.json();
  if (!Array.isArray(body) || !body.every(item => item && Number.isSafeInteger(item.tournament_id) && typeof item.tournament_name === "string" && typeof item.registration_number === "string" && typeof item.registration_status === "string")) throw new Error("invalid-registration-list");
  return body as PersonalRegistrationSummary[];
}

export async function getRegistrationSummary(userId: string, tournamentId: string, signal?: AbortSignal): Promise<RegistrationSummary> {
  const response = await apiFetch(`/staff/tournaments/${encodeURIComponent(tournamentId)}/registration-summary`, { signal }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error("Could not load registration summary");
  return response.json();
}
