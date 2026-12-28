import { matchPath, request } from "@/features/brackets/api/request";
import type { MatchDetails } from "@/features/brackets/api/schemas";

export const getMatch = (id: number, matchId: number, signal?: AbortSignal) =>
  request<MatchDetails>(matchPath(id, matchId), signal);
