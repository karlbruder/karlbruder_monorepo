import { apiFetch } from "@/lib/api-client";

export type AthletePaymentStatus = "awaiting_payment" | "awaiting_payment_confirmation" | "proof_rejected" | "confirmed" | "awaiting_refund" | "refunded";

export type RegistrationCreate = {
  tag_ids?: number[];
  tournament_product_id: number;
  price_id: number;
  acceptance_language: "pt" | "en";
  acceptance_token: string;
  full_name: string;
  social_name: string | null;
  birth_date: string;
  identity_document_type: "cpf" | "passport";
  identity_document_number: string;
  email: string;
  phone: string;
  city: string;
  state_or_province: string | null;
  country: string;
  club: string | null;
  instructor_name: string | null;
  hema_experience_description: string | null;
  hema_started_year: number | null;
  previous_tournament_count: number;
  hema_ratings_reference: string | null;
  handedness: "right" | "left" | "ambidextrous" | null;
  category_or_eligibility_note: string | null;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  declares_truthful_information: boolean;
  declares_has_required_equipment: boolean;
  declares_physically_fit: boolean;
  accepts_rules: boolean;
  accepts_data_processing: boolean;
  acknowledges_inherent_risks: boolean;
  accepts_cancellation_policy: boolean;
  parental_consent_form_storage_key?: string | null;
  parental_consent_form_original_file_name?: string | null;
};

export type RegistrationCreated = {
  registration_number: string;
  registration_status: string;
  full_name: string;
  email: string;
  tournament_id: number;
  product_name?: string | null;
  product_description?: string | null;
};

export type OwnerRegistration = RegistrationCreated & {
  verified_amount_received?: string | number;
  payment_status?: AthletePaymentStatus;
  upgrade_version?: number;
  upgrade_history?: { product_name: string; price_amount: string; discount_increment: string; mode: string; created_at: string }[];
  parental_consent_required?: boolean;
  parental_consent_form_available?: boolean;
  user_id?: string;
  rules_version_id?: number | null;
  cancellation_policy_version_id?: number | null;
};

export class RegistrationRequestError extends Error {
  readonly status: number;
  readonly detail: string | null;

  constructor(status: number, detail: string | null) {
    super(`Registration request failed with HTTP ${status}`);
    this.status = status;
    this.detail = detail;
  }
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isVersionId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function isOwnerRegistration(value: unknown): value is OwnerRegistration {
  if (value === null || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const accountIdIsOptional = !("user_id" in record) || typeof record.user_id === "string";
  return (
    accountIdIsOptional &&
    (record.parental_consent_form_available === undefined || typeof record.parental_consent_form_available === "boolean") &&
    (record.rules_version_id == null || isVersionId(record.rules_version_id)) &&
    (record.cancellation_policy_version_id == null || isVersionId(record.cancellation_policy_version_id)) &&
    (record.product_name === undefined || isNullableString(record.product_name)) &&
    (record.product_description === undefined || isNullableString(record.product_description)) &&
    typeof record.registration_number === "string" &&
    typeof record.registration_status === "string" &&
    typeof record.full_name === "string" &&
    typeof record.email === "string" &&
    typeof record.tournament_id === "number"
  );
}

export async function updateRegistrationDetails(
  tournamentId: number, number: string, userId: string,
  details: Record<string, string | number | null>,
): Promise<void> {
  const response = await apiFetch(`/tournaments/${tournamentId}/registrations/${encodeURIComponent(number)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(details),
  }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new RegistrationRequestError(response.status, null);
}

export async function createRegistration(
  id: number,
  userId: string,
  payload: RegistrationCreate,
): Promise<RegistrationCreated> {
  const response = await apiFetch(`/tournaments/${id}/registrations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  }, { authentication: "required", expectedAccountId: userId });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = body && typeof body === "object" && "detail" in body && typeof body.detail === "string"
      ? body.detail
      : null;
    throw new RegistrationRequestError(response.status, detail);
  }
  if (
    response.status !== 201 || !body || typeof body !== "object" ||
    !("registration_number" in body) || typeof body.registration_number !== "string" ||
    !("registration_status" in body) || typeof body.registration_status !== "string" ||
    !("full_name" in body) || typeof body.full_name !== "string" ||
    !("email" in body) || typeof body.email !== "string" ||
    !("tournament_id" in body) || typeof body.tournament_id !== "number"
  ) {
    throw new Error("Invalid registration response");
  }
  return body as RegistrationCreated;
}

export async function listOwnRegistrations(
  tournamentId: number,
  userId: string,
  signal?: AbortSignal,
): Promise<OwnerRegistration[]> {
  const response = await apiFetch(`/tournaments/${tournamentId}/registrations`, {
    signal,
  }, { authentication: "required", expectedAccountId: userId });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(body)) {
    throw new Error(`http-${response.status}`);
  }
  if (!body.every(isOwnerRegistration)) {
    throw new Error("invalid-registration-list");
  }
  return body;
}

export async function getOwnRegistration(tournamentId: number, number: string, userId: string, signal?: AbortSignal): Promise<OwnerRegistration & { parental_consent_required: boolean }> {
  const response = await apiFetch(`/tournaments/${tournamentId}/registrations/${encodeURIComponent(number)}`, { signal }, { authentication: "required", expectedAccountId: userId });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`http-${response.status}`);
  if (!isOwnerRegistration(body) || body.tournament_id !== tournamentId || body.registration_number !== number || typeof body.parental_consent_required !== "boolean") throw new Error("invalid-registration");
  return body as OwnerRegistration & { parental_consent_required: boolean };
}
