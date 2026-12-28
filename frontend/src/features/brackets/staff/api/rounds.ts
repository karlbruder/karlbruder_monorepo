import { staffPath, write, type TournamentScope } from "@/features/brackets/staff/api/request";
import type { Bracket } from "@/features/brackets/api/schemas";

const roundPath = (scope: TournamentScope, roundId: number) => `${staffPath(scope.id)}/rounds/${roundId}`;

export const editPairings = (
  scope: TournamentScope,
  roundId: number,
  body: { pairs: [number, number][]; bye: number | null; allow_rematches: boolean },
) => write<Bracket>(scope, `${roundPath(scope, roundId)}/edit-pairings`, "POST", body);

export const publishRound = (scope: TournamentScope, roundId: number) =>
  write<Bracket>(scope, `${roundPath(scope, roundId)}/publish`, "POST", { publication_authorized: true });

export const closeRound = (scope: TournamentScope, roundId: number) =>
  write<Bracket>(scope, `${roundPath(scope, roundId)}/close`, "POST");
