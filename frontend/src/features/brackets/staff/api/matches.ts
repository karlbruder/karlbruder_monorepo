import { request } from "@/features/brackets/api/request";
import type { MatchDetails } from "@/features/brackets/api/schemas";
import { staffMatchPath, write, type MatchScope } from "@/features/brackets/staff/api/request";
import type { MatchResult, MatchVideo } from "@/features/brackets/staff/api/schemas";

export const getStaffMatch = (id: number, matchId: number, account: string, signal?: AbortSignal) =>
  request<MatchDetails>(staffMatchPath(id, matchId), signal, account);

const staffMatch = (scope: MatchScope) => staffMatchPath(scope.id, scope.matchId);

export const startMatch = (scope: MatchScope) =>
  write<MatchDetails>(scope, `${staffMatch(scope)}/start`, "POST");

export const restartMatch = (scope: MatchScope) =>
  write<MatchDetails>(scope, `${staffMatch(scope)}/restart`, "POST");

export const reopenMatch = (scope: MatchScope) =>
  write<MatchDetails>(scope, `${staffMatch(scope)}/reopen`, "POST");

export const saveMatchResult = (scope: MatchScope, result: MatchResult) =>
  write<MatchDetails>(scope, `${staffMatch(scope)}/record-result`, "POST", result);

export const saveMatchVideo = (scope: MatchScope, video: MatchVideo) =>
  write<MatchDetails>(scope, staffMatch(scope), "PATCH", video);
