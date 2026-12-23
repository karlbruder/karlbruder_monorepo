import type { TranslationKey } from "@/lib/i18n";
import { RegistrationRequestError } from "@/features/tournament/api/registrations";
export function registrationRequestMessage(error: unknown): TranslationKey {
  if (error instanceof RegistrationRequestError) {
    if (error.status === 401) return "sessionExpiredSignOutSignIn";
    if (error.status === 413) {
      return "parentalConsentServerSizeRejected";
    }
    if (error.status === 415) {
      return "parentalConsentServerRejected";
    }
    if (error.status === 400) {
      if (error.detail === "Registration is closed") return "registrationClosedNoDataWasSubmitted";
      if (error.detail === "Registration email must match account email") return "registrationEmailMustMatchAccountEmail";
      return "registrationRejected";
    }
    if (error.status === 409) {
      return error.detail === "Registration already exists"
        ? "duplicateRegistration"
        : "registrationConflict";
    }
    if (error.status === 422) return "registrationFieldsRejected";
  }
  return "registrationSubmissionFailed";
}
