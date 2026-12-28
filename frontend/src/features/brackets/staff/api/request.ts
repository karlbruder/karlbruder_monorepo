import { BracketRequestError, bracketPath, matchPath, request, type Method } from "@/features/brackets/api/request";

export const isPairingAuthorizationRequired = (error: unknown): boolean =>
  error instanceof BracketRequestError && error.code === "PAIRING_AUTHORIZATION_REQUIRED";

export type TournamentScope = { id: number; account: string; revision: number };
export type BracketScope = TournamentScope & { discipline: string };
export type MatchScope = TournamentScope & { matchId: number };

/** Every staff change carries the revision it was made against. */
export const write = <T>(scope: TournamentScope, path: string, method: Method, body: object = {}) =>
  request<T>(path, undefined, scope.account, { ...body, revision: scope.revision }, method);

export const staffPath = (id: number) => `/staff/tournaments/${id}`;

export const staffBracketPath = (id: number, discipline: string) => `/staff${bracketPath(id, discipline)}`;

export const staffMatchPath = (id: number, matchId: number) => `/staff${matchPath(id, matchId)}`;
