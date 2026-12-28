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
export type PenaltyColor = "white" | "yellow" | "red" | "black";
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
export type BracketArena = { name?: string; number: number; club?: string; judge_name?: string };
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
  id: number;
  max_exchanges_per_match?: number;
  control_points?: number;
  number: number;
  matches: Match[];
  bye: number | null;
  closed: boolean;
  published: boolean;
  pairing_audit?: PairingAudit;
  arenas?: BracketArena[];
  points?: Discipline["points"];
  match_time_limit_seconds?: number;
};
export type Bracket = {
  revision: number;
  discipline?: string;
  available_arenas?: BracketArena[];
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

export type MatchDetails = {
  revision: number;
  discipline: string;
  phase: Phase;
  round: Round;
  match: Match;
  participants: Participant[];
  penalties: Penalty[];
  points: Discipline["points"];
  time_limit: number;
};

export interface Tournament {
  id: number;
  name: string;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  registration_opens_on: string | null;
  registration_closes_on: string | null;
  is_registration_closed: boolean;
}
