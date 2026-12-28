import type { PenaltyColor, Phase, MatchExchange } from "@/features/brackets/api/schemas";

export type PenaltyCreate = {
  competitor_id: number;
  color: PenaltyColor;
  deduction?: number | null;
  /** Only for cards issued outside a match. */
  phase?: Phase | null;
  reason?: string | null;
  issued_at?: string | null;
};
export type PenaltyUpdate = {
  deduction?: number | null;
  reason?: string | null;
  issued_at?: string | null;
};
export type ManualCompetitor = { name: string; club: string; experience?: number | null };
export type ArenaSelection = { arena_numbers?: number[] };
export type MatchResult = {
  exchanges: Omit<MatchExchange, "points" | "number">[];
  outcome: string;
  confirmed: boolean;
  video: string;
  publication_authorized: boolean;
};
export type MatchVideo = { video: string; publication_authorized: boolean };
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
