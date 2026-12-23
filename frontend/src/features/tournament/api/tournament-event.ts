import { apiFetch } from "@/lib/api-client";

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
  ends_at?: string | null;
  location: string | null;
  registration_opens_on: string | null;
  registration_closes_on: string | null;
  is_registration_closed: boolean;
  refunds_allowed?: boolean;
  equipment_requirements: string | null;
};

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isVersionId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isPolicyVersion(value: unknown): value is PolicyVersion | null {
  if (value === null) return true;
  if (!value || typeof value !== "object") return false;
  const { version_id, title, original_file_name, content_type } = value as Partial<PolicyVersion>;
  return isVersionId(version_id)
    && typeof title === "string" && title.trim().length > 0
    && typeof original_file_name === "string" && original_file_name.trim().length > 0
    && typeof content_type === "string" && content_type.length > 0;
}

function isAcceptanceEvidence(event: Partial<Tournament>): boolean {
  return ["pt", "en"].every(language => {
    const key = language as "pt" | "en";
    const content = event.acceptance_content?.[key];
    const declarations = content?.declarations;
    return typeof event.acceptance_tokens?.[key] === "string"
      && /^[a-f0-9]{64}$/.test(event.acceptance_tokens[key])
      && isPolicyVersion(content?.policies?.rules?.document)
      && isPolicyVersion(content?.policies?.cancellation_policy?.document)
      && declarations !== undefined
      && ["accepts_rules", "accepts_data_processing", "declares_truthful_information", "acknowledges_inherent_risks", "declares_has_required_equipment", "declares_physically_fit", "accepts_cancellation_policy"].every(name => typeof declarations[name as keyof typeof declarations] === "string");
  });
}

function isTournament(value: unknown): value is Tournament {
  if (value === null || typeof value !== "object") return false;
  const event = value as Record<string, unknown>;
  return (
    typeof event.id === "number" && Number.isSafeInteger(event.id) && event.id > 0 &&
    typeof event.slug === "string" && event.slug.length > 0 &&
    typeof event.name === "string" && event.name.trim().length > 0 &&
    typeof event.starts_at === "string" &&
    (event.ends_at === undefined || isNullableString(event.ends_at)) &&
    isAcceptanceEvidence(event) &&
    typeof event.is_registration_closed === "boolean" &&
    (event.refunds_allowed === undefined || typeof event.refunds_allowed === "boolean") &&
    isNullableString(event.location) &&
    isNullableString(event.registration_opens_on) &&
    isNullableString(event.registration_closes_on) &&
    isNullableString(event.equipment_requirements)
  );
}

export async function getTournament(id: number, userId?: string, signal?: AbortSignal): Promise<Tournament> {
  const response = await apiFetch(`/tournaments/${id}`, { signal }, { authentication: "optional", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  const body: unknown = await response.json();
  if (!isTournament(body) || body.id !== id) throw new Error("invalid-tournament");
  return body;
}
