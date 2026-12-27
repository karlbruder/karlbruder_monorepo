import { bracketPath, request, staffPath, write, type BracketScope, type TournamentScope } from "@/features/brackets/api/request";
import type { ArenaSelection, Bracket, Overview, Phase } from "@/features/brackets/api/schemas";

export const getOverview = (id: number, signal?: AbortSignal) =>
  request<Overview>(`/tournaments/${id}/brackets`, signal);

export const getBracket = (id: number, discipline: string, signal?: AbortSignal, account?: string) =>
  request<Bracket>(bracketPath(id, discipline, !!account), signal, account);

const staffBracket = (scope: BracketScope) => bracketPath(scope.id, scope.discipline, true);

export const setRoundCount = (scope: BracketScope, qualification_round_count: number | null) =>
  write<Bracket>(scope, staffBracket(scope), "PATCH", { qualification_round_count });

export const finishQualification = (scope: BracketScope, confirm_early_finish: boolean) =>
  write<Bracket>(scope, `${staffBracket(scope)}/finish-qualification`, "POST", { confirm_early_finish });

export const generateRound = (scope: BracketScope, body: ArenaSelection & { allow_rematches: boolean }) =>
  write<Bracket>(scope, `${staffBracket(scope)}/qualification-rounds`, "POST", body);

export const generateFinals = (scope: BracketScope, body: ArenaSelection & { resolved_ids?: number[] }) =>
  write<Bracket>(scope, `${staffBracket(scope)}/finals`, "POST", body);

export const generateTieBreaks = (scope: BracketScope, body: ArenaSelection & { phase: "final_ties" | "tag_ties" }) =>
  write<Bracket>(scope, `${staffBracket(scope)}/tie-breaks`, "POST", body);

export const resolveTieBreak = (scope: TournamentScope, tieBreakId: number, competitor_ids: number[]) =>
  write<Bracket>(scope, `${staffPath(scope.id)}/tie-breaks/${tieBreakId}/placements`, "PUT", { competitor_ids, confirm_resolution: true });

export const publishResults = (scope: BracketScope, resolved_ids?: number[]) =>
  write<Bracket>(scope, `${staffBracket(scope)}/publish-results`, "POST", { resolved_ids });

export const invalidatePhase = (scope: BracketScope, phase: Phase) =>
  write<Bracket>(scope, `${staffBracket(scope)}/phases/${phase}/invalidate`, "POST");
