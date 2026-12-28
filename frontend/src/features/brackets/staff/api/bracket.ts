import { request } from "@/features/brackets/api/request";
import type { Bracket, Phase } from "@/features/brackets/api/schemas";
import { staffBracketPath, staffPath, write, type BracketScope, type TournamentScope } from "@/features/brackets/staff/api/request";
import type { ArenaSelection } from "@/features/brackets/staff/api/schemas";

export const getStaffBracket = (id: number, discipline: string, account: string, signal?: AbortSignal) =>
  request<Bracket>(staffBracketPath(id, discipline), signal, account);

const staffBracket = (scope: BracketScope) => staffBracketPath(scope.id, scope.discipline);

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
  write<Bracket>(scope, `${staffPath(scope.id)}/tie-breaks/${tieBreakId}/resolve`, "POST", { competitor_ids, confirm_resolution: true });

export const publishResults = (scope: BracketScope, resolved_ids?: number[]) =>
  write<Bracket>(scope, `${staffBracket(scope)}/publish-results`, "POST", { resolved_ids });

export const invalidatePhase = (scope: BracketScope, phase: Phase) =>
  write<Bracket>(scope, `${staffBracket(scope)}/phases/${phase}/invalidate`, "POST");
