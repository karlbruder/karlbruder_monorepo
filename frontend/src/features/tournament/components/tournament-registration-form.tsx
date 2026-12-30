import { useTranslation } from "react-i18next";
import { type TranslationKey } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { useRef, useState } from "react";
import type { FormEvent, ChangeEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { createRegistration, RegistrationRequestError } from "@/features/tournament/api/registrations";
import { getTournament } from "@/features/tournament/api/tournament-event";
import { stageParentalConsentForm } from "@/features/tournament/api/parental-consent";
import { useTournamentProducts } from "@/features/tournament/hooks/use-tournament-products";
import { isMinorAtTournamentStart } from "@/features/tournament/utils/is-minor-at-tournament-start";
import { validateParentalConsentFormFile } from "@/features/tournament/utils/validate-parental-consent-form-file";
import { readRegistration, requiredDeclarations, type RegistrationFormErrors } from "@/features/tournament/utils/read-registration";
import { registrationRequestMessage } from "@/features/tournament/utils/registration-request-message";
import { RegistrationProgress } from "@/features/tournament/components/registration-progress";
import { RegistrationProductOptions } from "@/features/tournament/components/registration-product-options";
import { TournamentDocumentButton } from "@/features/tournament/components/tournament-document-button";
import { TournamentDocuments } from "@/features/tournament/components/tournament-documents";
import { RegistrationSuccess } from "@/features/tournament/components/registration-success";
import { TagChoices } from "@/features/tournament/components/tag-choices";
import { useTournamentTags } from "@/features/tournament/hooks/use-tournament-tags";
import { captureSessionScope } from "@/lib/session-scope";
import { routes } from "@/routes";
import type { AdditionalTournamentDocument, Tournament, RegistrationCreated } from "@/features/tournament/api/schemas";

type Props = {
  tournament: Tournament;
  user: User;
  additionalDocuments?: AdditionalTournamentDocument[];
  onRegistrationCreated?: (registration: RegistrationCreated) => void;
};

function Field({ name, label, errors, type = "text", required = false, placeholder, min }: {
  name: string;
  label: string;
  errors: RegistrationFormErrors;
  type?: string;
  required?: boolean;
  placeholder?: string;
  min?: string;
}) {
  const { t } = useTranslation("common");
  const error = errors[name];
  return (
    <div className="registration-field">
      <label htmlFor={name}>{label}{required && " *"}</label>
      <input
        id={name} name={name} type={type} required={required} placeholder={placeholder} min={min}
        aria-invalid={Boolean(error)} aria-describedby={error ? `${name}-error` : undefined}
      />
      {error && <span id={`${name}-error`} className="registration-field-error">{t(error)}</span>}
    </div>
  );
}

export default function TournamentRegistrationForm({
  tournament: initialTournament,
  user,
  additionalDocuments,
  onRegistrationCreated,
}: Props) {
  const { t } = useTranslation("common");
  const { language } = useLanguage();
  const [tournament, setTournament] = useState(initialTournament);
  const acceptanceContent = tournament.acceptance_content[language];
  const [errors, setErrors] = useState<RegistrationFormErrors>({});
  const [requestError, setRequestError] = useState<TranslationKey | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<RegistrationCreated | null>(null);
  const [birthDateForDisplay, setBirthDateForDisplay] = useState("");
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const tags = useTournamentTags({ userId: user.id, tournamentId: tournament.id });
  const productsQuery = useTournamentProducts(tournament.id, user.id);
  const products = productsQuery.isError ? [] : (productsQuery.data ?? []);
  const productsState = productsQuery.isError ? "error" : productsQuery.isPending ? "loading" : "ready";
  const requestPending = useRef(false);

  const refreshProducts = async () => {
    await productsQuery.refetch();
  };

  const showParentalConsentFormField = !tournament.is_internal && Boolean(birthDateForDisplay)
    && isMinorAtTournamentStart(birthDateForDisplay, tournament.starts_at);

  const refreshPolicies = async (form: HTMLFormElement) => {
    const refreshed = await getTournament(tournament.id, user.id);
    setTournament(refreshed);
    form.querySelectorAll<HTMLInputElement>('.registration-declarations input').forEach(input => { input.checked = false; });
    setRequestError("termsChangedReadUpdatedContentConfirm");
  };

  const revalidateEditedFields = (event: ChangeEvent<HTMLFormElement>) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return;
    const name = target.name;
    if (!name) return;
    const form = event.currentTarget;
    const productId = Number(new FormData(form).get("tournament_product_id"));
    const { errors: updated } = readRegistration(
      form, user.email, tournament.starts_at, "", tournament.acceptance_tokens[language], language,
      products.find(product => product.id === productId), tournament.is_internal === true,
    );
    const affected = new Set([name]);
    if (name === "hema_started_year" || name === "hema_experience_description") {
      affected.add("hema_started_year");
      affected.add("hema_experience_description");
    }
    if (name === "birth_date") affected.add("parental_consent_form");
    setErrors(previous => {
      const next = { ...previous };
      for (const field of affected) {
        if (!(field in previous)) continue;
        if (field === "parental_consent_form" && name === field && target instanceof HTMLInputElement && target.files?.length) continue;
        if (updated[field]) next[field] = updated[field];
        else delete next[field];
      }
      return next;
    });
    if (name === "parental_consent_form" && target instanceof HTMLInputElement && target.files?.[0]) {
      const file = target.files[0];
      void validateParentalConsentFormFile(file).then(error => {
        if (target.files?.[0] !== file) return;
        setErrors(previous => {
          if (!(name in previous)) return previous;
          const next = { ...previous };
          if (error) next[name] = error;
          else delete next[name];
          return next;
        });
      });
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (requestPending.current) return;
    const form = event.currentTarget;
    const { payload, errors: nextErrors, parentalConsentFormFile } = readRegistration(
      event.currentTarget,
      user.email,
      tournament.starts_at,
      birthDateForDisplay,
      tournament.acceptance_tokens[language],
      language,
      products.find(product => product.id === selectedProductId),
      tournament.is_internal === true,
    );
    for (const name of Object.keys(nextErrors)) {
      const control = form.querySelector(`[name="${name}"]`);
      const section = control?.closest("details.registration-section");
      if (section instanceof HTMLDetailsElement) section.open = true;
    }
    setErrors(nextErrors);
    setRequestError(null);
    if (!payload || !tags.data) return;

    const scope = captureSessionScope();
    if (parentalConsentFormFile) {
      const clientFileError = await validateParentalConsentFormFile(parentalConsentFormFile);
      if (!scope.isCurrent()) return;
      if (clientFileError) {
        const section = form.querySelector("#parental_consent_form")?.closest("details.registration-section");
        if (section instanceof HTMLDetailsElement) section.open = true;
        setErrors(previous => ({ ...previous, parental_consent_form: clientFileError }));
        return;
      }
    }

    requestPending.current = true;
    setPending(true);
    try {
      let registrationPayload = { ...payload, tag_ids: selectedTags };
      if (parentalConsentFormFile) {
        const storageKey = await stageParentalConsentForm(tournament.id, user.id, parentalConsentFormFile);
        scope.throwIfChanged();
        registrationPayload = {
          ...registrationPayload,
          parental_consent_form_storage_key: storageKey,
          parental_consent_form_original_file_name: parentalConsentFormFile.name,
        };
      }
      const created = await createRegistration(tournament.id, user.id, registrationPayload);
      scope.throwIfChanged();
      form.dispatchEvent(new Event("form-saved", { bubbles: true }));
      if (onRegistrationCreated) {
        onRegistrationCreated(created);
      } else {
        setResult(created);
      }
    } catch (error) {
      if (!scope.isCurrent()) return;
      if (error instanceof RegistrationRequestError && error.status === 409 && error.detail === "Registration option is unavailable") {
        setSelectedProductId(null);
        setRequestError("registrationOptionsChanged");
        await refreshProducts();
      } else if (error instanceof RegistrationRequestError && error.status === 409 && error.detail === "Registration terms changed; refresh before accepting") {
        try {
          await refreshPolicies(form);
        } catch {
          setRequestError("termsRefreshFailed");
        }
      } else if (error instanceof Error && error.message.startsWith("presigned-upload-")) {
        setRequestError("unableToUploadParentalConsentForm");
      } else if (error instanceof Error && error.message.startsWith("http-")) {
        setRequestError("unableToUploadParentalConsentForm");
      } else {
        setRequestError(registrationRequestMessage(error));
      }
    } finally {
      requestPending.current = false;
      setPending(false);
    }
  };

  if (result) return <RegistrationSuccess result={result} tournament={tournament} />;

  return (
    <form className="registration-form" aria-label={t("registrationForm")} onSubmit={submit} onChange={revalidateEditedFields} noValidate>
      <RegistrationProgress current={1} />
      {Object.keys(errors).length > 0 && <p className="registration-error-summary" role="alert">{t("highlightedFieldsNotice")}</p>}
      {requestError && <p className="registration-error-summary" role="alert">{t(requestError)}</p>}

      <fieldset className="registration-fieldset" disabled={pending}>
        <RegistrationProductOptions
          products={products}
          productsState={productsState}
          selectedProductId={selectedProductId}
          errors={errors}
          onSelect={setSelectedProductId}
          onRetry={() => void refreshProducts()}
        />
        <details className="registration-card registration-section" open role="region" aria-labelledby="registration-personal-title">
          <summary id="registration-personal-title" className="registration-section-title"><h2><span>01</span> {t("personalDetails")}</h2></summary>
          <div className="registration-grid">
            <Field name="full_name" label={t("fullName")} errors={errors} required />
            <Field name="social_name" label={t("preferredNameOptional")} errors={errors} />
            <div className="registration-field">
              <label htmlFor="email">{t("accountEmail")} *</label>
              <input id="email" name="email" type="email" value={user.email ?? ""} readOnly aria-invalid={Boolean(errors.email)} />
              {errors.email && <span className="registration-field-error">{t(errors.email)}</span>}
            </div>
            <Field name="phone" label={t("phoneNumber")} errors={errors} type="tel" required />
            <div className="registration-field">
              <label htmlFor="identity_document_type">{t("identityDocument")} *</label>
              <select id="identity_document_type" name="identity_document_type" required aria-invalid={Boolean(errors.identity_document_type)}>
                <option value="">{t("select")}</option><option value="cpf">CPF</option><option value="passport">{t("passport")}</option>
              </select>
              {errors.identity_document_type && <span className="registration-field-error">{t(errors.identity_document_type)}</span>}
            </div>
            <Field name="identity_document_number" label={t("documentNumber")} errors={errors} required />
            <div className="registration-field">
              <label htmlFor="birth_date">{t("dateOfBirth")} *</label>
              <input
                id="birth_date"
                name="birth_date"
                type="date"
                required
                value={birthDateForDisplay}
                onChange={(event) => setBirthDateForDisplay(event.target.value)}
                aria-invalid={Boolean(errors.birth_date)}
                aria-describedby={errors.birth_date ? "birth_date-error" : undefined}
              />
              {errors.birth_date && (
                <span id="birth_date-error" className="registration-field-error">{t(errors.birth_date)}</span>
              )}
            </div>
            <Field name="country" label={t("country")} errors={errors} required />
            <Field name="city" label={t("city")} errors={errors} required />
            <Field name="state_or_province" label={t("stateProvinceOptional")} errors={errors} />
          </div>
          <p className="registration-help">{t("registrationEmailMatchNotice")}</p>
        </details>

        <details className="registration-card registration-section" open role="region" aria-labelledby="registration-sport-title">
          <summary id="registration-sport-title" className="registration-section-title"><h2><span>02</span> {t("experience")}</h2></summary>
          <div className="registration-grid">
            <Field name="hema_experience_description" label={t("hemaPracticeDuration")} errors={errors} placeholder={t("experienceExample")} />
            <Field name="hema_started_year" label={t("yearYouStartedHema")} errors={errors} type="number" min="1" />
            <p className="registration-help registration-grid-wide">{t("enterPracticeDurationStartYearBoth")}</p>
            <Field name="previous_tournament_count" label={t("previousTournaments")} errors={errors} type="number" min="0" required placeholder={t("noPreviousTournamentsHint")} />
            <Field name="club" label={t("clubOptional")} errors={errors} />
            <Field name="instructor_name" label={t("responsibleInstructorOptional")} errors={errors} />
            <Field name="hema_ratings_reference" label={t("hemaRatingsReferenceOptional")} errors={errors} />
            <div className="registration-field">
              <label htmlFor="handedness">{t("handednessOptional")}</label>
              <select id="handedness" name="handedness" aria-invalid={Boolean(errors.handedness)}>
                <option value="">{t("notSpecified")}</option><option value="right">{t("rightHanded")}</option><option value="left">{t("leftHanded")}</option><option value="ambidextrous">{t("ambidextrous")}</option>
              </select>
              {errors.handedness && <span className="registration-field-error">{t(errors.handedness)}</span>}
            </div>
            <div className="registration-field registration-grid-wide">
              <label htmlFor="category_or_eligibility_note">{t("categorySpecialCaseOptional")}</label>
              <textarea id="category_or_eligibility_note" name="category_or_eligibility_note" rows={3} />
              <span className="registration-help">{t("eligibilityReviewNotice")}</span>
            </div>
          </div>
          {(!tags.data || tags.data.length > 0) && <h3>{t("yourTags")}</h3>}
          {tags.isPending && <p role="status">{t("loadingTags")}</p>}
          {tags.isError && <p role="alert">{t("couldNotLoadTags")} <button type="button" onClick={() => void tags.refetch()}>{t("retry")}</button></p>}
          {Boolean(tags.data?.length) && <><TagChoices tags={tags.data!} selected={selectedTags} onChange={setSelectedTags} hint={t("optionalSelectAny")} /><p>{t("tagsChangeUntilRegistrationCloses")}</p></>}
        </details>

        <TournamentDocuments policies={acceptanceContent.policies} tournamentId={tournament.id}
          additionalDocuments={additionalDocuments} userId={user.id} />

        <details className="registration-card registration-section" open role="region" aria-labelledby="registration-safety-title">
          <summary id="registration-safety-title" className="registration-section-title"><h2><span>03</span> {t("safetyParticipation")}</h2></summary>
          <div className="registration-grid">
            <Field name="emergency_contact_name" label={t("emergencyContact")} errors={errors} required />
            <Field name="emergency_contact_phone" label={t("emergencyContactPhone")} errors={errors} type="tel" required />
          </div>
          {showParentalConsentFormField && (
            <div className="registration-minor-panel">
              <p className="registration-help registration-grid-wide">{t("minorParticipant")}</p>
              <p className="registration-help registration-grid-wide">
                {t("minorConsentInstructions")}
              </p>
              <p className="registration-help registration-grid-wide">
                {t("eventDisclosureNotice")}
              </p>
              <p className="registration-help registration-grid-wide">
                {t("minorAgeVerificationNotice")}
              </p>
              <div className="registration-field registration-grid-wide">
                <label htmlFor="parental_consent_form">{t("signedParentalConsentForm")} *</label>
                <input
                  id="parental_consent_form"
                  name="parental_consent_form"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                  aria-invalid={Boolean(errors.parental_consent_form)}
                  aria-describedby={errors.parental_consent_form ? "parental_consent_form-error" : undefined}
                />
                {errors.parental_consent_form && (
                  <span id="parental_consent_form-error" className="registration-field-error">{t(errors.parental_consent_form)}</span>
                )}
              </div>
            </div>
          )}
          {tournament.equipment_requirements && (
            <div className="registration-documents">
              <details>
                <summary>{t("view")} {t("requiredEquipment").toLowerCase()}</summary>
                <p>{tournament.equipment_requirements}</p>
              </details>
            </div>
          )}
          <p className="registration-help">{t("declarationsRecordedNotice")}</p>
          <div className="registration-declarations">
            {requiredDeclarations.map(([name, purpose, policyName]) => {
              const file = purpose && acceptanceContent.policies[purpose].document;
              const inputId = `registration-${name}`;
              return (
                <div key={name}>
                  <div className="registration-choice">
                    <input id={inputId} type="checkbox" name={name} aria-invalid={Boolean(errors[name])} />
                    <span>
                      <label htmlFor={inputId}>{acceptanceContent.declarations[name]} *</label>
                      {file && purpose && policyName && (
                        <> <TournamentDocumentButton key={file.version_id} label={file.title} className="registration-policy-inline"
                          tournamentId={tournament.id} purpose={purpose} versionId={file.version_id} userId={user.id}>
                          {file.title} <span aria-hidden="true">↗</span>
                        </TournamentDocumentButton></>
                      )}
                      {name === "accepts_data_processing" && (
                        <> <a className="registration-policy-inline" href={routes.privacy} target="_blank" rel="noopener noreferrer"
                          aria-label={`${t("privacyPolicy")} ${t("opensInNewTab")}`}>
                          {t("privacyPolicy")} <span aria-hidden="true">↗</span>
                        </a></>
                      )}
                    </span>
                  </div>
                  {errors[name] && <span className="registration-field-error">{t(errors[name])}</span>}
                </div>
              );
            })}
          </div>
        </details>

        <div className="registration-submit-row">
          <button className="registration-submit" type="submit" disabled={pending || !tags.data}>{t(pending ? "submittingRegistration" : "submitMyRegistration")}</button>
          <p>{t("submittingDoesNotConfirmReservePlace")}</p>
        </div>
      </fieldset>
    </form>
  );
}
