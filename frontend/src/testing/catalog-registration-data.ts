import type { OwnerRegistration, TournamentProduct, TournamentTag } from "@/features/tournament/api/schemas";
import { catalogNumber } from "@/testing/catalog-notice-data";

export const catalogRegistrationProducts: TournamentProduct[] = [
  { id: 1, product_id: 1, name: "Competidor", description: "Participação na competição", price_id: 1, amount: "120.00", currency: "BRL" },
];

export const catalogRegistrationTags: TournamentTag[] = [];

export const catalogOwnerRegistration: OwnerRegistration & {
  social_name: string;
  phone: string;
  identity_document_type: string;
  identity_document_number: string;
  birth_date: string;
  country: string;
  city: string;
  state_or_province: string;
  hema_experience_description: string;
  hema_started_year: number;
  previous_tournament_count: number;
  club: string;
  instructor_name: string;
  hema_ratings_reference: string;
  category_or_eligibility_note: string;
  handedness: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
} = {
  tournament_id: 1,
  registration_number: catalogNumber,
  registration_status: "confirmed",
  full_name: "Atleta de exemplo",
  social_name: "",
  email: "athlete@example.test",
  phone: "+55 11 0000-0000",
  identity_document_type: "cpf",
  identity_document_number: "00000000000",
  birth_date: "2000-01-01",
  country: "Brasil",
  city: "São Carlos",
  state_or_province: "SP",
  hema_experience_description: "2 anos",
  hema_started_year: 2024,
  previous_tournament_count: 0,
  club: "",
  instructor_name: "",
  hema_ratings_reference: "",
  category_or_eligibility_note: "",
  handedness: "right",
  emergency_contact_name: "Contato de exemplo",
  emergency_contact_phone: "+55 11 0000-0001",
  parental_consent_required: false,
  product_name: "Inscrição de exemplo",
};
