import type { UpgradeAction, StaffUpgradeRequest } from "@/features/tournament/api/schemas";
import { upgradeRequest, upgradePath } from "@/features/tournament/api/registration-upgrades";

export const applyUpgrade = (userId: string, tournamentId: number, number: string, action: UpgradeAction) => upgradeRequest(userId, `/staff${upgradePath(tournamentId, number)}/upgrade`, { method: "POST", body: JSON.stringify(action) });

export const listPendingUpgradeRequests = (userId: string, offset: number, signal?: AbortSignal) => upgradeRequest<{ items: StaffUpgradeRequest[]; total: number; offset: number; limit: number }>(userId, `/staff/tournaments/upgrade-requests?offset=${offset}`, { signal });
