import { bracketPath, matchPath, staffPath, write, type BracketScope, type MatchScope, type TournamentScope } from "@/features/brackets/api/request";
import type { Bracket, MatchDetails, PenaltyCreate, PenaltyUpdate } from "@/features/brackets/api/schemas";

export const createOutsidePenalty = (scope: BracketScope, body: PenaltyCreate) =>
  write<Bracket>(scope, `${bracketPath(scope.id, scope.discipline, true)}/penalties`, "POST", body);

export const createMatchPenalty = (scope: MatchScope, body: PenaltyCreate) =>
  write<MatchDetails>(scope, `${matchPath(scope.id, scope.matchId, true)}/penalties`, "POST", body);

const penaltyPath = (scope: TournamentScope, penaltyId: number) => `${staffPath(scope.id)}/penalties/${penaltyId}`;

export const updatePenalty = (scope: TournamentScope, penaltyId: number, body: PenaltyUpdate) =>
  write<Bracket>(scope, penaltyPath(scope, penaltyId), "PATCH", body);

export const deletePenalty = (scope: TournamentScope, penaltyId: number) =>
  write<Bracket>(scope, penaltyPath(scope, penaltyId), "DELETE");
