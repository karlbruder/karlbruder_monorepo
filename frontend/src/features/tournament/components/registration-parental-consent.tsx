import { useTranslation } from "react-i18next";
import { useRef, useState, type FormEvent } from "react";
import {
  downloadParentalConsentForm,
  stageParentalConsentForm,
  submitParentalConsentForm,
} from "@/features/tournament/api/parental-consent";
import { validateParentalConsentFormFile } from "@/features/tournament/utils/validate-parental-consent-form-file";
import { useOpenFetchedBlob } from "@/hooks/use-open-fetched-blob";
import { captureSessionScope } from "@/lib/session-scope";

export function RegistrationParentalConsent({
  tournamentId,
  registrationNumber,
  userId,
  required,
  available,
  cancelled,
  onUploaded,
}: {
  tournamentId: number;
  registrationNumber: string;
  userId: string;
  required: boolean;
  available: boolean;
  cancelled: boolean;
  onUploaded: () => Promise<unknown>;
}) {
  const { t } = useTranslation("common");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const consentDocument = useOpenFetchedBlob();

  async function submitConsent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !required) return;
    const form = event.currentTarget;
    const input = form.elements.namedItem("parental_consent_form");
    const file = input instanceof HTMLInputElement ? input.files?.[0] : undefined;
    busy.current = true;
    setPending(true);
    setFailed(false);
    const scope = captureSessionScope();
    try {
      if (!file || await validateParentalConsentFormFile(file)) throw new Error("invalid file");
      scope.throwIfChanged();
      const storageKey = await stageParentalConsentForm(tournamentId, userId, file);
      scope.throwIfChanged();
      await submitParentalConsentForm(tournamentId, registrationNumber, userId, {
        storage_key: storageKey,
        original_file_name: file.name,
      });
      form.reset();
      await onUploaded();
    } catch {
      if (scope.isCurrent()) setFailed(true);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <>
      {available && (
        <div className="registration-consent-document">
          <p>{t("signedParentalConsentFormSubmitted")}</p>
          <button
            type="button"
            disabled={consentDocument.opening}
            onClick={() => void consentDocument.open(() => downloadParentalConsentForm(tournamentId, registrationNumber, userId))}
          >
            {consentDocument.opening ? t("openingForm") : t("openSignedParentalConsentForm")}
          </button>
          {consentDocument.failed && <p role="alert">{t("couldNotOpenFormTryAgain")}</p>}
        </div>
      )}
      {!cancelled && required && (
        <form onSubmit={submitConsent}>
          <p role="status">{t("parentalConsentParticipationNotice")}</p>
          <label htmlFor="parental_consent_form_existing">{t("signedParentalConsentForm")}</label>
          <input
            id="parental_consent_form_existing"
            name="parental_consent_form"
            type="file"
            accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
            disabled={pending}
          />
          <p>{t("parentalConsentRequiredFile")}</p>
          {failed && <p role="alert">{t("unableToUploadParentalConsentForm")}</p>}
          <button type="submit" disabled={pending}>{t(pending ? "uploadingForm" : "uploadForm")}</button>
        </form>
      )}
    </>
  );
}
