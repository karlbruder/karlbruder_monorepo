import { matchPath, request, write, type MatchScope } from "@/features/brackets/api/request";
import type { MatchDetails, MatchResult, MatchVideo } from "@/features/brackets/api/schemas";

export const getMatch = (id: number, matchId: number, signal?: AbortSignal, account?: string) =>
  request<MatchDetails>(matchPath(id, matchId, !!account), signal, account);

const staffMatch = (scope: MatchScope) => matchPath(scope.id, scope.matchId, true);

export const startMatch = (scope: MatchScope) =>
  write<MatchDetails>(scope, `${staffMatch(scope)}/start`, "POST");

export const restartMatch = (scope: MatchScope) =>
  write<MatchDetails>(scope, `${staffMatch(scope)}/restart`, "POST");

export const reopenMatch = (scope: MatchScope) =>
  write<MatchDetails>(scope, `${staffMatch(scope)}/reopen`, "POST");

export const saveMatchResult = (scope: MatchScope, result: MatchResult) =>
  write<MatchDetails>(scope, `${staffMatch(scope)}/result`, "PUT", result);

export const saveMatchVideo = (scope: MatchScope, video: MatchVideo) =>
  write<MatchDetails>(scope, `${staffMatch(scope)}/video`, "PUT", video);
