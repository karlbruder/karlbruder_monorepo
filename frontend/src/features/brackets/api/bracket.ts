import { bracketPath, request } from "@/features/brackets/api/request";
import type { Bracket, Overview } from "@/features/brackets/api/schemas";

export const getOverview = (id: number, signal?: AbortSignal) =>
  request<Overview>(`/tournaments/${id}/brackets`, signal);

export const getBracket = (id: number, discipline: string, signal?: AbortSignal) =>
  request<Bracket>(bracketPath(id, discipline), signal);
