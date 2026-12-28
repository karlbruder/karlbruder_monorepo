import { staffBracketPath, staffMatchPath, staffPath, write, type BracketScope, type MatchScope, type TournamentScope } from "@/features/brackets/staff/api/request";
import type { Bracket, MatchDetails } from "@/features/brackets/api/schemas";
import type { PenaltyCreate, PenaltyUpdate } from "@/features/brackets/staff/api/schemas";

export const createOutsidePenalty = (scope: BracketScope, body: PenaltyCreate) =>
  write<Bracket>(scope, `${staffBracketPath(scope.id, scope.discipline)}/penalties`, "POST", body);

export const createMatchPenalty = (scope: MatchScope, body: PenaltyCreate) =>
  write<MatchDetails>(scope, `${staffMatchPath(scope.id, scope.matchId)}/penalties`, "POST", body);

const penaltyPath = (scope: TournamentScope, penaltyId: number) => `${staffPath(scope.id)}/penalties/${penaltyId}`;

export const updatePenalty = (scope: TournamentScope, penaltyId: number, body: PenaltyUpdate) =>
  write<Bracket>(scope, penaltyPath(scope, penaltyId), "PATCH", body);

export const deletePenalty = (scope: TournamentScope, penaltyId: number) =>
  write<Bracket>(scope, penaltyPath(scope, penaltyId), "DELETE");
