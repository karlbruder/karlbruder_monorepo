export type TournamentStatus =
  | "future"
  | "upcoming"
  | "comingSoon"
  | "live"
  | "concluded"
  | "registrationOpen"
  | "registrationClosed";

export type TournamentStatusSource = {
  starts_at: string;
  ends_at: string | null;
  registration_opens_on?: string | null;
  registration_closes_on?: string | null;
  is_registration_closed?: boolean;
};
