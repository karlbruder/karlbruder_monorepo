import { apiFetch } from "@/lib/api-client";
import type { Waitlist } from "@/features/tournament/api/schemas";

export class WaitlistError extends Error {
  readonly status: number;
  readonly detail: unknown;
  constructor(status: number, detail?: unknown) { super(`http-${status}`); this.status = status; this.detail = detail; }
}

async function request<T>(userId: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(`/staff/tournaments/${path}`, {
    ...init,
  }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) {
    const body: { detail?: unknown } | null = await response.json().catch(() => null);
    throw new WaitlistError(response.status, body?.detail);
  }
  return response.json();
}

export function getWaitlist(userId: string, tournamentId: string, signal?: AbortSignal) {
  return request<Waitlist>(userId, `${encodeURIComponent(tournamentId)}/waitlist`, { signal });
}

export function confirmWaitlist(userId: string, tournamentId: string, number: string) {
  return request<{ registration_status: string }>(userId, `${encodeURIComponent(tournamentId)}/registrations/${encodeURIComponent(number)}/confirm`, { method: "POST" });
}
