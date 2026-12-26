import type { BracketSettings } from "@/features/tournament/types/bracket-settings";

export type TournamentTagDraft = {
  name: string;
  eligibility_description: string;
};

export type AdditionalDocumentDraft = {
  title: string;
  file: File;
};

export type TournamentDraft = {
  name: string;
  slug: string;
  description: string;
  starts_on: string;
  ends_on: string;
  location: string;
  schedule: string;
  registration_opens_on: string;
  registration_closes_on: string;
  payment_due_on: string;
  pix_key: string;
  equipment_requirements: string;
  is_internal: boolean;
  is_registration_closed: boolean;
  refunds_allowed: boolean;
  avoid_club_opponents?: boolean;
  avoid_club_judges?: boolean;
  disciplines: BracketSettings["disciplines"];
  qualification_format: BracketSettings["qualification_format"];
  finals_format: BracketSettings["finals_format"];
  scoring: NonNullable<BracketSettings["scoring"]>;
  arenas: NonNullable<BracketSettings["arenas"]>;
  cover?: File;
  rules?: File;
  cancellation_policy?: File;
  additional_documents: AdditionalDocumentDraft[];
  tags: TournamentTagDraft[];
};
