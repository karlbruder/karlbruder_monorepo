import { apiFetch } from "@/lib/api-client";
import type { PersonalRegistrationSummary } from "@/features/tournament/api/schemas";

export async function listPersonalRegistrations(userId: string, signal?: AbortSignal): Promise<PersonalRegistrationSummary[]> {
  const response = await apiFetch("/tournaments/registrations", { signal }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  const body: unknown = await response.json();
  if (!Array.isArray(body) || !body.every(item => item && Number.isSafeInteger(item.tournament_id) && typeof item.tournament_name === "string" && typeof item.registration_number === "string" && typeof item.registration_status === "string")) throw new Error("invalid-registration-list");
  return body as PersonalRegistrationSummary[];
}
