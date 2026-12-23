import type { TranslationKey, AppLanguage } from "@/lib/i18n";
import type { RegistrationCreate } from "@/features/tournament/api/registrations";
import type { TournamentProduct } from "@/features/tournament/api/tournament-offered-products";
import { isMinorAtTournamentStart } from "@/features/tournament/utils/is-minor-at-tournament-start";

export type RegistrationFormErrors = Record<string, TranslationKey>;

export const requiredDeclarations = [
  ["accepts_rules", "rules", "tournamentRules"],
  ["accepts_cancellation_policy", "cancellation_policy", "cancellationPolicy"],
  ["accepts_data_processing"],
  ["declares_truthful_information"],
  ["acknowledges_inherent_risks"],
  ["declares_has_required_equipment"],
  ["declares_physically_fit"],
] as const;

export function readRegistration(
  form: HTMLFormElement,
  accountEmail: string | undefined,
  tournamentStartsAt: string,
  birthDateFallback: string,
  acceptanceToken: string,
  acceptanceLanguage: AppLanguage,
  selectedProduct: TournamentProduct | undefined,
): { payload: RegistrationCreate | null; errors: RegistrationFormErrors; parentalConsentFormFile: File | null } {
  const data = new FormData(form);
  const value = (key: string) => String(data.get(key) ?? "").trim();
  const optional = (key: string) => value(key) || null;
  const errors: RegistrationFormErrors = {};
  if (!selectedProduct || selectedProduct.price_id === null) errors.tournament_product_id = "requiredField";
  const requiredText = [
    "full_name", "birth_date", "identity_document_number", "phone", "city", "country",
    "emergency_contact_name", "emergency_contact_phone",
  ];
  for (const key of requiredText) {
    if (key === "birth_date") continue;
    if (!value(key)) errors[key] = "requiredField";
  }
  const birthDate = value("birth_date") || birthDateFallback.trim();
  if (!birthDate) errors.birth_date = "requiredField";
  if (!accountEmail) errors.email = "signInWithAccountEmailAddress";

  const documentType = value("identity_document_type");
  if (documentType !== "cpf" && documentType !== "passport") {
    errors.identity_document_type = "chooseDocumentType";
  }
  const duration = optional("hema_experience_description");
  const year = value("hema_started_year");
  if (!duration && !year) errors.hema_experience_description = "enterPracticeDurationStartYear";
  if (year && (!/^\d+$/.test(year) || Number(year) < 1 || !Number.isSafeInteger(Number(year)))) {
    errors.hema_started_year = "enterValidYear";
  }
  const priorCount = value("previous_tournament_count");
  if (!/^\d+$/.test(priorCount) || !Number.isSafeInteger(Number(priorCount))) {
    errors.previous_tournament_count = "enterZeroPositiveWholeNumber";
  }

  const handedness = value("handedness");
  if (handedness && !["right", "left", "ambidextrous"].includes(handedness)) {
    errors.handedness = "chooseValidOption";
  }
  for (const [key] of requiredDeclarations) {
    if (data.get(key) !== "on") errors[key] = "declarationRequired";
  }
  const needsParentalConsentForm = Boolean(birthDate) && isMinorAtTournamentStart(birthDate, tournamentStartsAt);
  let parentalConsentFormFile: File | null = null;
  if (needsParentalConsentForm) {
    const fileInput = form.elements.namedItem("parental_consent_form");
    const fileFromInput =
      fileInput instanceof HTMLInputElement && fileInput.files && fileInput.files.length > 0
        ? fileInput.files[0]
        : null;
    const fileFromFormData = data.get("parental_consent_form");
    const resolvedFile =
      fileFromInput && fileFromInput.size > 0
        ? fileFromInput
        : fileFromFormData instanceof File && fileFromFormData.size > 0
          ? fileFromFormData
          : null;
    if (!resolvedFile) {
      errors.parental_consent_form = "parentalConsentRequiredFile";
    } else {
      parentalConsentFormFile = resolvedFile;
    }
  }

  if (Object.keys(errors).length > 0) return { payload: null, errors, parentalConsentFormFile: null };

  return {
    errors,
    parentalConsentFormFile,
    payload: {
      acceptance_token: acceptanceToken,
      tournament_product_id: selectedProduct!.id,
      price_id: selectedProduct!.price_id!,
      acceptance_language: acceptanceLanguage,
      full_name: value("full_name"),
      social_name: optional("social_name"),
      birth_date: birthDate,
      identity_document_type: documentType as RegistrationCreate["identity_document_type"],
      identity_document_number: value("identity_document_number"),
      email: accountEmail!.trim(),
      phone: value("phone"),
      city: value("city"),
      state_or_province: optional("state_or_province"),
      country: value("country"),
      club: optional("club"),
      instructor_name: optional("instructor_name"),
      hema_experience_description: duration,
      hema_started_year: year ? Number(year) : null,
      previous_tournament_count: Number(priorCount),
      hema_ratings_reference: optional("hema_ratings_reference"),
      handedness: (handedness || null) as RegistrationCreate["handedness"],
      category_or_eligibility_note: optional("category_or_eligibility_note"),
      emergency_contact_name: value("emergency_contact_name"),
      emergency_contact_phone: value("emergency_contact_phone"),
      declares_truthful_information: true,
      declares_has_required_equipment: true,
      declares_physically_fit: true,
      accepts_rules: true,
      accepts_data_processing: true,
      acknowledges_inherent_risks: true,
      accepts_cancellation_policy: true,
    },
  };
}
