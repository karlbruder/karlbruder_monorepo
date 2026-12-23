import type { DisciplineCapacity } from "@/features/tournament/types/bracket-settings";
import type { TournamentTag } from "@/features/tournament/api/tournament-tags";
import { apiFetch } from "@/lib/api-client";
import type { AthletePaymentStatus } from "@/features/tournament/api/registrations";

export type StaffRegistrationSummary = {
  payment_status?: AthletePaymentStatus;
  consumes_capacity?: boolean;
  product_name: string | null;
  registration_number: string;
  full_name: string;
  social_name: string | null;
  registration_status: string;
  parental_consent_required: boolean;
  tags: TournamentTag[];
};

export type StaffRegistrationTotals = { total: number; confirmed_count: number };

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

export type PersonalRegistrationSummary = {
  tournament_id: number;
  tournament_name: string;
  registration_number: string;
  registration_status: string;
};

export async function listPersonalRegistrations(userId: string, signal?: AbortSignal): Promise<PersonalRegistrationSummary[]> {
  const response = await apiFetch("/tournaments/registrations", { signal }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  const body: unknown = await response.json();
  if (!Array.isArray(body) || !body.every(item => item && Number.isSafeInteger(item.tournament_id) && typeof item.tournament_name === "string" && typeof item.registration_number === "string" && typeof item.registration_status === "string")) throw new Error("invalid-registration-list");
  return body as PersonalRegistrationSummary[];
}

export type SummaryCounts = { total: number; confirmed: number; cancelled: number; occupied_seats: number };
export type SummaryMetric = { amount: string; complete: boolean; missing_registration_count: number };
export type SummaryMoney = { currency: "BRL"; registration_prices: SummaryMetric; discounts: SummaryMetric; after_discounts: SummaryMetric; received: SummaryMetric };
export type RegistrationSummary = { tournament_id: number; generated_at: string; counts: SummaryCounts; disciplines: DisciplineCapacity[]; money: SummaryMoney; products: { tournament_product_id: number | null; name: string | null; available_for_registration: boolean; consumes_capacity: boolean; counts: SummaryCounts; money: SummaryMoney }[] };

export async function getRegistrationSummary(userId: string, tournamentId: string, signal?: AbortSignal): Promise<RegistrationSummary> {
  const response = await apiFetch(`/staff/tournaments/${encodeURIComponent(tournamentId)}/registration-summary`, { signal }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error("Could not load registration summary");
  return response.json();
}
