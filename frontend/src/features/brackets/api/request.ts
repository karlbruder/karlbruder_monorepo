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

export type Method = "POST" | "PATCH" | "DELETE";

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

export const bracketPath = (id: number, discipline: string) =>
  `/tournaments/${id}/brackets/${encodeURIComponent(discipline)}`;

export const matchPath = (id: number, matchId: number) => `/tournaments/${id}/matches/${matchId}`;
