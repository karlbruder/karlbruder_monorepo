import { request } from "@/features/brackets/api/request";
import { staffBracketPath, staffPath, write, type BracketScope, type TournamentScope } from "@/features/brackets/staff/api/request";
import type { Bracket } from "@/features/brackets/api/schemas";
import type { ManualCompetitor, Registration } from "@/features/brackets/staff/api/schemas";

export const getRegistrations = (id: number, account: string, signal?: AbortSignal, discipline?: string) =>
  request<Registration[]>(`${staffPath(id)}/competitor-candidates${discipline ? `?discipline=${encodeURIComponent(discipline)}` : ""}`, signal, account);

const competitorsPath = (scope: BracketScope) => `${staffBracketPath(scope.id, scope.discipline)}/competitors`;

export const addCompetitor = (scope: BracketScope, competitor: ManualCompetitor) =>
  write<Bracket>(scope, competitorsPath(scope), "POST", competitor);

export const addCompetitors = (scope: BracketScope, competitors: ManualCompetitor[]) =>
  write<Bracket>(scope, `${competitorsPath(scope)}/batch`, "POST", { competitors });

export const importRegistrations = (scope: BracketScope, registration_ids: number[], pass_ids: number[]) =>
  write<Bracket>(scope, `${competitorsPath(scope)}/import-registrations`, "POST", { registration_ids, pass_ids });

export const setCompetitorActive = (scope: TournamentScope, competitorId: number, active: boolean) =>
  write<Bracket>(scope, `${staffPath(scope.id)}/competitors/${competitorId}`, "PATCH", { active });
