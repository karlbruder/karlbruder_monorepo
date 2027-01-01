import type { User } from "@supabase/supabase-js";
import type { Tournament } from "@/features/tournament/api/schemas";
import { acceptanceEvidence } from "@/testing/acceptance-evidence";

export const catalogUser = { id: "catalog", email: "athlete@example.test", app_metadata: {}, user_metadata: {}, aud: "authenticated", created_at: "2027-01-01T00:00:00Z" } as User;
export const catalogTournament: Tournament = { id: 1, name: "Torneio de exemplo", slug: "exemplo", starts_at: "2027-01-31T12:00:00Z", location: null, registration_opens_on: "2026-12-01", registration_closes_on: "2027-01-15", is_registration_closed: false, refunds_allowed: false, equipment_requirements: null, ...acceptanceEvidence };
export const catalogNumber = "T1-000001-1";
export const registration = { tournament_id: 1, registration_number: catalogNumber, registration_status: "confirmed", full_name: "Atleta de exemplo", email: "athlete@example.test", parental_consent_required: false, product_name: "Inscrição de exemplo" };
export const payment = { registration_number: catalogNumber, registration_fee_amount: "120.00", amount_received: "120.00", payment_due_at: null, payment_options: { pix: { pix_key: null } }, latest_payment_proof: null };
