export type PresignedUploadUrl = {
  storage_key: string;
  upload_url: string;
  expires_in_seconds: number;
  required_headers: Record<string, string>;
};

export type PolicyPurpose = "rules" | "cancellation_policy";

export type DocumentPurpose = PolicyPurpose;

export type AdditionalTournamentDocument = {
  id: number;
  document_id: number;
  is_public: boolean;
  title: string;
  original_file_name: string;
  content_type: string;
};

export type PolicyVersion = {
  version_id: number;
  title: string;
  original_file_name: string;
  content_type: string;
};

export type AcceptanceContent = {
  policies: Record<PolicyPurpose, { document: PolicyVersion | null }>;
  declarations: {
    accepts_rules: string; accepts_data_processing: string; declares_truthful_information: string;
    acknowledges_inherent_risks: string; declares_has_required_equipment: string;
    declares_physically_fit: string; accepts_cancellation_policy: string;
  };
};

export type Tournament = {
  acceptance_content: Record<"pt" | "en", AcceptanceContent>;
  acceptance_tokens: Record<"pt" | "en", string>;
  id: number;
  name: string;
  slug: string;
  starts_at: string;
  is_internal?: boolean;
  ends_at?: string | null;
  location: string | null;
  registration_opens_on: string | null;
  registration_closes_on: string | null;
  is_registration_closed: boolean;
  refunds_allowed?: boolean;
  equipment_requirements: string | null;
};

export type BracketScoringMethod = "clean" | "subtraction" | "afterblow";

export type BracketControlPointsMode = "unchanged" | "add_one" | "specific";

export type BracketControlPoints = {
  mode: BracketControlPointsMode;
  value: number | null;
};

export type BracketScoring = {
  method: BracketScoringMethod;
  double_enabled: boolean;
  control_points?: BracketControlPoints;
};

export type BracketArena = {
  number: number;
  club: string;
  name?: string;
  judge_name: string;
};

export type DisciplineSlug =
  | "longsword"
  | "sabre"
  | "rapier"
  | "rapier_dagger"
  | "singlestick"
  | "sword_buckler"
  | "sidesword";

export type BracketFormat =
  | "round_robin"
  | "double_elimination"
  | "single_elimination"
  | "swiss";

export type BracketRegion = "limbs" | "torso" | "head";

export type BracketPoints = Record<BracketRegion, number>;

export type BracketSettings = {
  avoid_club_opponents?: boolean;
  avoid_club_judges?: boolean;
  disciplines: { competitor_capacity?: number | null; max_exchanges_per_match?: number; control_points?: number;
    max_exchanges_per_match_by_phase?: Partial<Record<"qualification" | "finals" | "qualification_ties" | "final_ties", number>>;
    discipline: DisciplineSlug; points: BracketPoints; match_time_limit_seconds?: number }[];
  qualification_format: BracketFormat | "none";
  finals_format: BracketFormat | "none";
  scoring?: BracketScoring;
  arenas?: BracketArena[];
};

export type DisciplineCapacity = {
  id: number;
  discipline: DisciplineSlug;
  capacity: number | null;
  occupied: number;
};

export type TournamentMessageRecipient = {
  user_id: string;
  name: string;
  email: string | null;
};

export type ParentalConsentFormUploadUrl = PresignedUploadUrl;

export type PaymentProofSummary = {
  original_file_name: string;
  content_type: string;
  size_bytes: number;
  submitted_at: string;
};

export type RegistrationPaymentInstructions = {
  registration_number: string;
  registration_fee_amount: string | number | null;
  amount_received?: string | number | null;
  payment_due_at: string | null;
  payment_options: {
    pix: {
      pix_key: string | null;
    };
  };
  latest_payment_proof: PaymentProofSummary | null;
  proof_history?: (PaymentProofSummary & { id: number; review: { decision: "approved" | "rejected"; rejection_reason: string | null } | null })[];
  current_review?: { document_id: number; decision: "approved" | "rejected"; rejection_reason: string | null; reviewed_at: string } | null;
};

export type PaymentProofUploadUrl = PresignedUploadUrl;

export type ReviewQueue = {
  items: { registration_number: string; tournament_id: number; tournament_name: string; full_name: string; document_id: number; submitted_at: string }[];
  total: number; limit: number; offset: number;
};

export type ProofReview = {
  id: number; document_id: number; decision: string; rejection_reason: string | null;
  reviewed_by_user_id: string; reviewed_at: string;
};

export type ReviewDetail = {
  registration: {
    tournament_id: number; registration_number: string; registration_status: string;
    full_name: string; social_name: string | null; birth_date: string;
    identity_document_type: string; identity_document_number: string;
    club: string | null; instructor_name: string | null;
    hema_experience_description: string | null; hema_started_year: number | null;
    previous_tournament_count: number; category_or_eligibility_note: string | null;
    declares_has_required_equipment: boolean; declares_physically_fit: boolean;
    accepts_rules: boolean; staff_safety_note: string | null;
  };
  tournament_name: string; registration_fee_amount: string | number | null;
  consumes_capacity?: boolean;
  payment_due_at: string | null; disciplines: DisciplineCapacity[];
  equipment_requirements: string | null; latest_document_id: number | null;
  documents: { id: number; document_type: string; original_file_name: string; content_type: string; size_bytes: number; submitted_at: string }[];
  reviews: ProofReview[];
};

export type ReviewDecision =
  | { document_id: number; decision: "approved"; amount_received: string; requirements_checked: true }
  | { document_id: number; decision: "rejected"; rejection_reason: string };

export type DecisionResult = {
  review: ProofReview; registration_status: string;
  notification_result: "not_required" | "sent" | "lookup_failed" | "unavailable" | "send_failed";
};

export type RegistrationRefund = {
  id: number;
  amount_owed: string;
  refund_status: "awaiting_refund" | "completed";
  due_on: string;
  completed_at: string | null;
};

export type StaffRegistrationRefund = RegistrationRefund & {
  tournament_id: number;
  tournament_name: string;
  registration_number: string;
  full_name: string;
  obligated_at: string;
};

export type RefundQueue = {
  items: StaffRegistrationRefund[];
  total: number;
  limit: number;
  offset: number;
};

export type UpgradeTarget = { offering_id: number; name: string; description: string; amount: string };

export type UpgradeRequest = { id: number; source_version: number; target_offering_id: number; product_name: string; quoted_amount: string; status: string };

export type UpgradeAction = { target_offering_id: number; expected_version: number; mode: "paid" | "complimentary"; request_id?: number; requirements_checked: boolean; expected_price_amount?: string; expected_received?: string };

export type StaffUpgradeRequest = { id: number; tournament_id: number; tournament_name: string; registration_number: string; full_name: string; product_name: string; quoted_amount: string; created_at: string };

export type AthletePaymentStatus = "awaiting_payment" | "awaiting_payment_confirmation" | "proof_rejected" | "confirmed" | "awaiting_refund" | "refunded";

export type RegistrationCreate = {
  tag_ids?: number[];
  tournament_product_id: number;
  price_id: number;
  acceptance_language: "pt" | "en";
  acceptance_token: string;
  full_name: string;
  social_name: string | null;
  birth_date: string;
  identity_document_type: "cpf" | "passport";
  identity_document_number: string;
  email: string;
  phone: string;
  city: string;
  state_or_province: string | null;
  country: string;
  club: string | null;
  instructor_name: string | null;
  hema_experience_description: string | null;
  hema_started_year: number | null;
  previous_tournament_count: number;
  hema_ratings_reference: string | null;
  handedness: "right" | "left" | "ambidextrous" | null;
  category_or_eligibility_note: string | null;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  declares_truthful_information: boolean;
  declares_has_required_equipment: boolean;
  declares_physically_fit: boolean;
  accepts_rules: boolean;
  accepts_data_processing: boolean;
  acknowledges_inherent_risks: boolean;
  accepts_cancellation_policy: boolean;
  parental_consent_form_storage_key?: string | null;
  parental_consent_form_original_file_name?: string | null;
};

export type RegistrationCreated = {
  registration_number: string;
  registration_status: string;
  full_name: string;
  email: string;
  tournament_id: number;
  product_name?: string | null;
  product_description?: string | null;
};

export type OwnerRegistration = RegistrationCreated & {
  verified_amount_received?: string | number;
  payment_status?: AthletePaymentStatus;
  upgrade_version?: number;
  upgrade_history?: { product_name: string; price_amount: string; discount_increment: string; mode: string; created_at: string }[];
  parental_consent_required?: boolean;
  parental_consent_form_available?: boolean;
  user_id?: string;
  rules_version_id?: number | null;
  cancellation_policy_version_id?: number | null;
};

export type StaffProduct = {
  id: number;
  name: string;
  description: string;
  is_active: boolean;
  price_id: number | null;
  amount: string | number | null;
  currency: string | null;
  tournaments: { id: number; name: string; offering_id?: number; consumes_capacity?: boolean; capacity_editable?: boolean }[];
};

export type ProductDraft = { name: string; description: string; amount: string; consumes_capacity?: boolean };

export type OfferingSelection = { existing_product_ids: number[]; new_products: ProductDraft[] };

export type StaffRegistrationSummary = {
  payment_status?: AthletePaymentStatus;
  consumes_capacity?: boolean;
  product_name: string | null;
  registration_number: string;
  full_name: string;
  social_name: string | null;
  registration_status: string;
  parental_consent_required: boolean;
  tags: TournamentTag[];
};

export type StaffRegistrationTotals = { total: number; confirmed_count: number };

export type PersonalRegistrationSummary = {
  tournament_id: number;
  tournament_name: string;
  registration_number: string;
  registration_status: string;
};

export type SummaryCounts = { total: number; confirmed: number; cancelled: number; occupied_seats: number };

export type SummaryMetric = { amount: string; complete: boolean; missing_registration_count: number };

export type SummaryMoney = { currency: "BRL"; registration_prices: SummaryMetric; discounts: SummaryMetric; after_discounts: SummaryMetric; received: SummaryMetric };

export type RegistrationSummary = { tournament_id: number; generated_at: string; counts: SummaryCounts; disciplines: DisciplineCapacity[]; money: SummaryMoney; products: { tournament_product_id: number | null; name: string | null; available_for_registration: boolean; consumes_capacity: boolean; counts: SummaryCounts; money: SummaryMoney }[] };

export type StaffTournament = {
  bracket_settings?: BracketSettings | null;
  id: number;
  name: string;
  slug: string;
  starts_at: string;
  ends_at: string | null;
  is_internal: boolean;
  registration_opens_on: string | null;
  registration_closes_on: string | null;
  is_registration_closed: boolean;
  refunds_allowed?: boolean;
  [key: string]: unknown;
};

export type StaffPolicyDocument = {
  id: number;
  document_id: number;
  title: string;
  original_file_name: string;
  is_public: boolean;
};

export type StaffPolicyDocuments = Partial<Record<DocumentPurpose, StaffPolicyDocument>>;

export type TournamentProduct = {
  consumes_capacity?: boolean;
  capacity_full?: boolean;
  id: number;
  product_id: number;
  name: string;
  description: string;
  price_id: number | null;
  amount: string | number | null;
  currency: string | null;
};

export type TournamentTag = { id: number; tournament_id: number; name: string; eligibility_description: string };

export type Waitlist = {
  disciplines: DisciplineCapacity[];
  registrations: StaffRegistrationSummary[];
};

export interface CatalogTournament {
  id: number;
  name: string;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  registration_opens_on: string | null;
  registration_closes_on: string | null;
  is_registration_closed: boolean;
}
