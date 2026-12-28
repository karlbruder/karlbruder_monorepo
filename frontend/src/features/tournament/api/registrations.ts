import { apiFetch } from "@/lib/api-client";
import type { RegistrationCreate, RegistrationCreated, OwnerRegistration } from "@/features/tournament/api/schemas";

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
    method: "PATCH",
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
