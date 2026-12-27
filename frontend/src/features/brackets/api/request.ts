import { apiFetch } from "@/lib/api-client";

export class BracketRequestError extends Error {
  readonly code?: string;
  readonly status?: number;

  constructor(code?: string, status?: number) {
    super("Bracket request failed");
    this.name = "BracketRequestError";
    this.code = code;
    this.status = status;
  }
}

export const isPairingAuthorizationRequired = (error: unknown): boolean =>
  error instanceof BracketRequestError && error.code === "PAIRING_AUTHORIZATION_REQUIRED";

export type Method = "POST" | "PUT" | "PATCH" | "DELETE";

export async function request<T>(
  path: string,
  signal?: AbortSignal,
  account?: string,
  body?: object,
  method?: Method,
): Promise<T> {
  const res = await apiFetch(
    path,
    {
      signal,
      ...(body
        ? {
            method: method ?? "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    },
    { authentication: account ? "required" : "optional", expectedAccountId: account },
  );
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const detail = data?.detail;
    const code = typeof detail === "string" ? detail : typeof detail?.code === "string" ? detail.code : undefined;
    throw new BracketRequestError(code, res.status);
  }
  return res.json() as Promise<T>;
}

export type TournamentScope = { id: number; account: string; revision: number };
export type BracketScope = TournamentScope & { discipline: string };
export type MatchScope = TournamentScope & { matchId: number };

/** Every staff change carries the revision it was made against. */
export const write = <T>(scope: TournamentScope, path: string, method: Method, body: object = {}) =>
  request<T>(path, undefined, scope.account, { ...body, revision: scope.revision }, method);

export const staffPath = (id: number) => `/staff/tournaments/${id}`;

export const bracketPath = (id: number, discipline: string, staff = false) =>
  `${staff ? "/staff" : ""}/tournaments/${id}/brackets/${encodeURIComponent(discipline)}`;

export const matchPath = (id: number, matchId: number, staff = false) =>
  `${staff ? "/staff" : ""}/tournaments/${id}/matches/${matchId}`;
