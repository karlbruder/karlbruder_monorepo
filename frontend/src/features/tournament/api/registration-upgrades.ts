import { apiFetch } from "@/lib/api-client";
import type { UpgradeTarget, UpgradeRequest, UpgradeAction, StaffUpgradeRequest } from "@/features/tournament/api/schemas";

async function request<T>(userId: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, { ...init, headers: init.body ? { "Content-Type": "application/json" } : undefined }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  return response.json() as Promise<T>;
}
const base = (tournamentId: number, number: string) => `/tournaments/${tournamentId}/registrations/${encodeURIComponent(number)}`;
export const getUpgradeTargets = async (userId: string, tournamentId: number, number: string, signal?: AbortSignal) => {
  const result = await request<UpgradeTarget[]>(userId, `${base(tournamentId, number)}/upgrade-targets`, { signal });
  if (!Array.isArray(result)) throw new Error("invalid-upgrade-targets");
  return result;
};
export const getUpgradeRequests = async (userId: string, tournamentId: number, number: string, signal?: AbortSignal) => {
  const result = await request<UpgradeRequest[]>(userId, `${base(tournamentId, number)}/upgrade-requests`, { signal });
  if (!Array.isArray(result)) throw new Error("invalid-upgrade-requests");
  return result;
};
export const createUpgradeRequest = (userId: string, tournamentId: number, number: string, target: number, version: number) => request<UpgradeRequest>(userId, `${base(tournamentId, number)}/upgrade-requests`, { method: "POST", body: JSON.stringify({ target_offering_id: target, expected_version: version }) });
export const applyUpgrade = (userId: string, tournamentId: number, number: string, action: UpgradeAction) => request(userId, `/staff${base(tournamentId, number)}/upgrade`, { method: "POST", body: JSON.stringify(action) });

export const listPendingUpgradeRequests = (userId: string, offset: number, signal?: AbortSignal) => request<{ items: StaffUpgradeRequest[]; total: number; offset: number; limit: number }>(userId, `/staff/tournaments/upgrade-requests?offset=${offset}`, { signal });
