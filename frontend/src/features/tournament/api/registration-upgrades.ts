import { apiFetch } from "@/lib/api-client";
import type { UpgradeTarget, UpgradeRequest } from "@/features/tournament/api/schemas";

export async function upgradeRequest<T>(userId: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, { ...init, headers: init.body ? { "Content-Type": "application/json" } : undefined }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  return response.json() as Promise<T>;
}
export const upgradePath = (tournamentId: number, number: string) => `/tournaments/${tournamentId}/registrations/${encodeURIComponent(number)}`;
export const getUpgradeTargets = async (userId: string, tournamentId: number, number: string, signal?: AbortSignal) => {
  const result = await upgradeRequest<UpgradeTarget[]>(userId, `${upgradePath(tournamentId, number)}/upgrade-targets`, { signal });
  if (!Array.isArray(result)) throw new Error("invalid-upgrade-targets");
  return result;
};
export const getUpgradeRequests = async (userId: string, tournamentId: number, number: string, signal?: AbortSignal) => {
  const result = await upgradeRequest<UpgradeRequest[]>(userId, `${upgradePath(tournamentId, number)}/upgrade-requests`, { signal });
  if (!Array.isArray(result)) throw new Error("invalid-upgrade-requests");
  return result;
};
export const createUpgradeRequest = (userId: string, tournamentId: number, number: string, target: number, version: number) => upgradeRequest<UpgradeRequest>(userId, `${upgradePath(tournamentId, number)}/upgrade-requests`, { method: "POST", body: JSON.stringify({ target_offering_id: target, expected_version: version }) });
