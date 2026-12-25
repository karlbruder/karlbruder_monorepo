import { apiFetch } from "@/lib/api-client";
import { captureSessionScope } from "@/lib/session-scope";

export type Discipline = {
  discipline: string;
  match_time_limit_seconds?: number;
  points: { limbs: number; torso: number; head: number };
};
export type Overview = {
  id: number;
  name: string;
  description: string | null;
  location: string | null;
  starts_at: string;
  disciplines: Discipline[];
};
export type TournamentDocument = {
  id: number;
  document_id: number;
  title: string;
  original_file_name: string;
  content_type: string;
  purpose?: "rules" | "cancellation_policy";
};
export type Participant = {
  id: number;
  name: string;
  club: string;
  active: boolean;
  disqualified?: boolean;
  tags?: string[];
  experience?: number | null;
  experience_known?: boolean;
  registration_id?: number | string | null;
};
export type Phase = "qualification" | "finals" | "qualification_ties" | "final_ties" | "tag_ties";
export type PenaltyColor = "warning" | "yellow" | "red" | "black";
export type Penalty = {
  id: number;
  competitor_id: number;
  match_id: number | null;
  phase_id: number | null;
  color: PenaltyColor;
  deduction: number | null;
  reason?: string | null;
  issued_by_user_id?: string | null;
  issued_at?: string | null;
};
export type PenaltyWrite = {
  revision: number;
  competitor_id: number;
  color: PenaltyColor;
  deduction?: number | null;
  match_id?: number | null;
  phase?: Phase | null;
  reason?: string | null;
  issued_at?: string | null;
};
export type Standing = Participant & {
  display_rank?: number | null;
  tie_needs_review?: boolean;
  for: number;
  against: number;
  wins: number;
  losses: number;
  draws: number;
  balance: number;
  units: number;
  first_bloods: number;
  byes: number;
  fights: number;
};
export type MatchExchange = {
  side: "a" | "b" | "none";
  kind: "limbs" | "torso" | "head" | "control" | "none" | "inconclusive" | "double" | "afterblow" | "ringout";
  occurred_at?: string | null;
  points?: number;
  number?: number;
};
export type CompetitionArena = { name?: string; number: number; club?: string; judge_name?: string };
export type Match = {
  id: number;
  a: number;
  b: number;
  exchanges: MatchExchange[];
  score_a: number;
  score_b: number;
  confirmed: boolean;
  video: string;
  outcome: string;
  time_expired?: boolean;
  started_at?: string | null;
  finished_at?: string | null;
  arena_number?: number;
  judge_club_conflict_count?: number;
  judge_or_competitor_club_missing?: boolean;
};
export type PairingAudit = {
  algorithm: string;
  networkx_version: string;
  seed: string;
  method: string;
  strict_future: boolean;
  rematches: number;
  authorized_by: string | null;
  objective: number[];
  generated: { pairs: [number, number][]; bye: number | null };
  edits?: unknown[];
};
export type Round = {
  max_exchanges_per_match?: number;
  control_points?: number;
  number: number;
  matches: Match[];
  bye: number | null;
  closed: boolean;
  published: boolean;
  pairing_audit?: PairingAudit;
  arenas?: CompetitionArena[];
  points?: Discipline["points"];
  match_time_limit_seconds?: number;
};
export type Competition = {
  revision: number;
  discipline?: string;
  available_arenas?: CompetitionArena[];
  disciplines: Discipline[];
  qualification_format?: string | null;
  finals_format?: string | null;
  state: {
    points: Discipline["points"];
    participants: Participant[];
    penalties?: Penalty[];
    phase_ids?: Partial<Record<Phase, number>>;
    qualification: Round[];
    finals: Round[];
    qualification_ties: Round[];
    final_ties: Round[];
    tag_ties?: Round[];
    qualification_round_count: number | null;
    qualification_planned_round_count?: number | null;
    configured_round_count?: number | null;
    qualification_early_finish?: { completed_rounds: number; planned_rounds: number } | null;
    completed: boolean;
    published: boolean;
  };
  standings: Standing[];
  final_standings: Standing[];
  round_standings: Record<string, Standing[]>;
  tag_standings?: Record<string, Standing[]>;
  manual_tie_options?: { id: number; phase: "final_ties" | "tag_ties"; tag: string | null; competitor_ids: number[] }[];
  promotion_tied_ids?: number[];
  tie_break_can_generate?: Partial<Record<"final_ties" | "tag_ties", boolean>>;
};
export type Registration = {
  id: number;
  name: string;
  club: string;
  pass_id: number;
  pass_name: string;
  registration_status: string;
  source_tournament_id: number;
  source_tournament_name: string;
};

export class CompetitionRequestError extends Error {
  readonly code?: string;
  readonly status?: number;

  constructor(code?: string, status?: number) {
    super("Competition request failed");
    this.name = "CompetitionRequestError";
    this.code = code;
    this.status = status;
  }
}

export const isPairingAuthorizationRequired = (error: unknown): boolean =>
  error instanceof CompetitionRequestError && error.code === "PAIRING_AUTHORIZATION_REQUIRED";

async function request<T>(
  path: string,
  signal?: AbortSignal,
  account?: string,
  body?: object,
  method?: "POST" | "PATCH" | "DELETE",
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
    throw new CompetitionRequestError(code, res.status);
  }
  return res.json() as Promise<T>;
}

export const getOverview = (id: number, signal?: AbortSignal) =>
  request<Overview>(`/tournaments/${id}/competition`, signal);

const path = (id: number, discipline: string, staff = false) =>
  `${staff ? "/staff" : ""}/tournaments/${id}/competition/${encodeURIComponent(discipline)}`;

export const getCompetition = (id: number, discipline: string, signal?: AbortSignal, account?: string) =>
  request<Competition>(path(id, discipline, !!account), signal, account);

export const getRegistrations = (id: number, account: string, signal?: AbortSignal, discipline?: string) =>
  request<Registration[]>(`/staff/tournaments/${id}/competition-registrations${discipline ? `?discipline=${encodeURIComponent(discipline)}` : ""}`, signal, account);

export const mutateCompetition = (id: number, discipline: string, account: string, body: object) =>
  request<Competition>(`${path(id, discipline, true)}/actions`, undefined, account, body);

export const createPenalty = (id: number, discipline: string, account: string, body: PenaltyWrite) =>
  request<Competition>(`${path(id, discipline, true)}/penalties`, undefined, account, body);

export const updatePenalty = (
  id: number,
  discipline: string,
  account: string,
  penaltyId: number,
  body: PenaltyWrite,
) => request<Competition>(`${path(id, discipline, true)}/penalties/${penaltyId}`, undefined, account, body, "PATCH");

export const deletePenalty = (
  id: number,
  discipline: string,
  account: string,
  penaltyId: number,
  revision: number,
) =>
  request<Competition>(
    `${path(id, discipline, true)}/penalties/${penaltyId}`,
    undefined,
    account,
    { revision },
    "DELETE",
  );

export const getPolicyDocuments = (id: number, signal?: AbortSignal) =>
  request<Record<string, TournamentDocument>>(`/tournaments/${id}/policy-documents`, signal);

export const getAdditionalDocuments = (id: number, account: string, signal?: AbortSignal) =>
  request<TournamentDocument[]>(`/tournaments/${id}/documents`, signal, account);

export async function getDocumentBlob(
  id: number,
  doc: TournamentDocument,
  signal?: AbortSignal,
  account?: string,
): Promise<Blob> {
  const scope = captureSessionScope();
  if (!doc.purpose && !account) throw new Error("signInToViewDocument");
  const downloadSignal = signal ? AbortSignal.any([signal, scope.signal]) : scope.signal;
  const collection = doc.purpose ? `policy-documents/${doc.purpose}` : "documents";
  const result = await request<{ download_url: string }>(
    `/tournaments/${id}/${collection}/${doc.id}/download-url`,
    downloadSignal,
    account,
  );
  scope.throwIfChanged();
  const url = new URL(result.download_url);
  if (!["https:", "http:"].includes(url.protocol)) throw new Error("invalidDocumentUrl");
  const response = await fetch(url.href, { credentials: "omit", signal: downloadSignal });
  if (!response.ok) throw new Error("couldNotOpenDocument");
  const blob = await response.blob();
  scope.throwIfChanged();
  if (!blob.size || !["application/pdf", "image/png", "image/jpeg"].includes(blob.type)) {
    throw new Error("invalidFile");
  }
  return blob;
}

export const getCompetitionCover = (id: number, signal?: AbortSignal) =>
  request<{ url: string | null }>(`/tournaments/${id}/competition-cover`, signal);
