import { apiFetch } from "@/lib/api-client";

export type UpgradeTarget = { offering_id: number; name: string; description: string; amount: string };
export type UpgradeRequest = { id: number; source_version: number; target_offering_id: number; product_name: string; quoted_amount: string; status: string };

type Action = { target_offering_id: number; expected_version: number; mode: "paid" | "complimentary"; request_id?: number; requirements_checked: boolean; expected_price_amount?: string; expected_received?: string };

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
export const applyUpgrade = (userId: string, tournamentId: number, number: string, action: Action) => request(userId, `/staff${base(tournamentId, number)}/upgrade`, { method: "POST", body: JSON.stringify(action) });

export type StaffUpgradeRequest = { id: number; tournament_id: number; tournament_name: string; registration_number: string; full_name: string; product_name: string; quoted_amount: string; created_at: string };
export const listPendingUpgradeRequests = (userId: string, offset: number, signal?: AbortSignal) => request<{ items: StaffUpgradeRequest[]; total: number; offset: number; limit: number }>(userId, `/staff/tournaments/upgrade-requests?offset=${offset}`, { signal });
