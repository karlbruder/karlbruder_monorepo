import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import "@/features/tournament/components/staff-bracket-settings.css";
import "@/features/tournament/components/tournament-documents.css";
import { StaffBracketSettings } from "@/features/tournament/components/staff-bracket-settings";
import type { BracketSettings } from "@/features/tournament/types/bracket-settings";
import type { AdditionalDocumentDraft, TournamentDraft, TournamentTagDraft } from "@/features/tournament/types/tournament-draft";
import { bracketSettingsError, emptyBracketSettings } from "@/features/tournament/utils/staff-bracket-settings";
import { staffScoringIsSupported } from "@/features/tournament/utils/staff-bracket-scoring";
import { StaffTournamentAdministrativeFields } from "@/features/tournament/components/staff-tournament-fields";
import { emptyStaffTournamentFieldValues } from "@/features/tournament/utils/staff-tournament-field-model";
import type { StaffTournamentFieldValues } from "@/features/tournament/types/staff-tournament-fields";
import { StaffPolicyRow } from "@/features/tournament/components/staff-policy-row";
import { StaffTournamentCoverPanel } from "@/features/tournament/components/staff-tournament-cover-panel";
import { StaffTagDefinition } from "@/features/tournament/components/tournament-tags";

const maxFileBytes = 10 * 1024 * 1024;
const coverTypes = ["image/png", "image/jpeg"];
const documentTypes = ["application/pdf", "image/png", "image/jpeg"];

type Props = {
  onSubmit: (draft: TournamentDraft) => Promise<void>;
  onCancel: () => void;
  children?: ReactNode;
};

const createErrorKeys: Record<string, { namespace: "competition" | "staffTournament"; key: string }> = {
  access_denied: { namespace: "competition", key: "accessDeniedStaff" },
  invalid_file_size: { namespace: "competition", key: "invalidFileSize" },
  invalid_file_name: { namespace: "competition", key: "invalidFileName" },
  invalid_products: { namespace: "competition", key: "invalidProducts" },
  product_unavailable: { namespace: "competition", key: "productUnavailable" },
  unsupported_competition_format: { namespace: "competition", key: "selectSwissAndRoundRobin" },
  unsupported_scoring_method: { namespace: "competition", key: "onlyCleanScoring" },
  unsupported_control_points: { namespace: "competition", key: "selectControlPointsOfThree" },
  refunds_require_policy: { namespace: "staffTournament", key: "publishCancellationPolicyBeforeRefunds" },
  slug_in_use: { namespace: "staffTournament", key: "slugInUse" },
};

function fileError(file: File, allowedTypes: string[], t: (key: string, options?: Record<string, string>) => string, label: string) {
  if (!file.size || file.size > maxFileBytes) return t("fileTooLarge", { label });
  if ([...file.name].length > 255) return t("invalidFileName");
  if (!allowedTypes.includes(file.type)) return t("invalidFileFormat", { label });
  return "";
}

function DraftDocumentRow({
  label,
  file,
  accept,
  hint,
  emptyLabel,
  actionLabel,
  replaceLabel,
  onSelect,
  onRemove,
  needsTitle = false,
  title,
  onTitleChange,
  titleLabel,
  confirmLabel,
  cancelLabel,
  fileLabel,
  removeLabel,
}: {
  label: string;
  file?: File;
  accept: string;
  hint: string;
  emptyLabel: string;
  actionLabel: string;
  replaceLabel: string;
  onSelect: (file: File | undefined) => void;
  onRemove?: () => void;
  needsTitle?: boolean;
  title?: string;
  onTitleChange?: (value: string) => void;
  titleLabel?: string;
  confirmLabel: string;
  cancelLabel: string;
  fileLabel: string;
  removeLabel: string;
}) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [draftFile, setDraftFile] = useState<File | undefined>();

  function closeForm() {
    setOpen(false);
    setDraftFile(undefined);
  }

  return (
    <StaffPolicyRow
      label={label}
      summary={<p>{file ? file.name : emptyLabel}</p>}
      actions={(
        <>
          {file && onRemove && (
            <button type="button" className="staff-document-danger" onClick={onRemove}>
              {removeLabel}
            </button>
          )}
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${inputId}-form`}
            onClick={() => open ? closeForm() : setOpen(true)}
          >
            {file ? replaceLabel : actionLabel}
          </button>
        </>
      )}
    >
      {open && (
        <div
          id={`${inputId}-form`}
          className="staff-policy-upload"
        >
          {needsTitle && (
            <>
              <label htmlFor={`${inputId}-document-title`}>{titleLabel}</label>
              <input
                id={`${inputId}-document-title`}
                type="text"
                required
                maxLength={200}
                value={title}
                onChange={event => onTitleChange?.(event.target.value)}
              />
            </>
          )}
          <label htmlFor={inputId}>{fileLabel}</label>
          <input
            id={inputId}
            type="file"
            accept={accept}
            onChange={event => setDraftFile(event.target.files?.[0])}
          />
          <p>{hint}</p>
          <div className="staff-policy-actions">
            <button
              type="button"
              className="staff-primary-button"
              disabled={!draftFile || (needsTitle && !title?.trim())}
              onClick={() => {
                if (!draftFile || (needsTitle && !title?.trim())) return;
                onSelect(draftFile);
                closeForm();
              }}
            >
              {confirmLabel}
            </button>
            <button type="button" onClick={closeForm}>{cancelLabel}</button>
          </div>
        </div>
      )}
    </StaffPolicyRow>
  );
}

export function TournamentCreateForm({
  onSubmit,
  onCancel,
  children,
}: Props) {
  const { t } = useTranslation("competition");
  const { t: tStaff } = useTranslation("staffTournament");
  const { t: tCommon } = useTranslation("common");
  const { t: tRegistration } = useTranslation("registration");

  const [values, setValues] = useState<StaffTournamentFieldValues>(emptyStaffTournamentFieldValues);
  const [bracketSettings, setBracketSettings] = useState<BracketSettings>(emptyBracketSettings);
  const [cover, setCover] = useState<File | undefined>();
  const [rules, setRules] = useState<File | undefined>();
  const [cancellationPolicy, setCancellationPolicy] = useState<File | undefined>();
  const [additionalDocuments, setAdditionalDocuments] = useState<AdditionalDocumentDraft[]>([]);
  const [additionalOpen, setAdditionalOpen] = useState(false);
  const [additionalTitle, setAdditionalTitle] = useState("");
  const [additionalFile, setAdditionalFile] = useState<File | undefined>();
  const [coverOpen, setCoverOpen] = useState(false);
  const [coverDraft, setCoverDraft] = useState<File | undefined>();
  const [tags, setTags] = useState<TournamentTagDraft[]>([]);
  const [tagName, setTagName] = useState("");
  const [tagDescription, setTagDescription] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const scoring = bracketSettings.scoring ?? emptyBracketSettings().scoring!;
  const unsupportedScoring = !staffScoringIsSupported(bracketSettings);

  function addAdditionalDocument() {
    if (!additionalTitle.trim() || !additionalFile) {
      setError(tStaff("chooseFileWithContent"));
      return;
    }
    const invalid = fileError(additionalFile, documentTypes, t, tStaff("additionalDocuments"));
    if (invalid) {
      setError(invalid);
      return;
    }
    setAdditionalDocuments(current => [...current, { title: additionalTitle.trim(), file: additionalFile }]);
    setAdditionalTitle("");
    setAdditionalFile(undefined);
    setAdditionalOpen(false);
    setError("");
  }

  function addTag() {
    if (!tagName.trim() || !tagDescription.trim()) {
      setError(tRegistration("couldNotSaveTag"));
      return;
    }
    setTags(current => [...current, { name: tagName.trim(), eligibility_description: tagDescription.trim() }]);
    setTagName("");
    setTagDescription("");
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");

    if (!values.name.trim()) {
      setError(t("enterTournamentName"));
      return;
    }
    if (!values.startsOn) {
      setError(t("enterTournamentDates"));
      return;
    }
    if (values.endsOn && values.endsOn < values.startsOn) {
      setError(t("endDateBeforeStart"));
      return;
    }
    if (values.registrationOpensOn && values.registrationClosesOn && values.registrationClosesOn < values.registrationOpensOn) {
      setError(t("registrationCloseBeforeOpen"));
      return;
    }

    const participantCapacity = values.competitorCapacity.trim() ? Number(values.competitorCapacity) : null;
    if (participantCapacity != null && (!Number.isSafeInteger(participantCapacity) || participantCapacity < 0)) {
      setError(t("enterValidCapacity"));
      return;
    }

    const settingsError = bracketSettingsError(bracketSettings, tStaff);
    if (settingsError) {
      setError(settingsError);
      return;
    }
    if (!staffScoringIsSupported(bracketSettings)) {
      setError(t("onlyCleanHitAndControlThree"));
      return;
    }
    if (values.refundsAllowed && !cancellationPolicy) {
      setError(tStaff("publishCancellationPolicyBeforeRefunds"));
      return;
    }

    const filesToCheck: [File | undefined, string[], string][] = [
      [cover, coverTypes, tStaff("tournamentCover")],
      [rules, documentTypes, tCommon("tournamentRules")],
      [cancellationPolicy, documentTypes, tCommon("cancellationPolicy")],
    ];
    for (const [file, allowedTypes, label] of filesToCheck) {
      if (!file) continue;
      const invalid = fileError(file, allowedTypes, t, label);
      if (invalid) {
        setError(invalid);
        return;
      }
    }

    setSaving(true);
    try {
      await onSubmit({
        name: values.name.trim(),
        slug: values.slug.trim(),
        description: values.description.trim(),
        starts_on: values.startsOn,
        ends_on: values.endsOn,
        location: values.location.trim(),
        schedule: values.schedule.trim(),
        competitor_capacity: participantCapacity,
        registration_opens_on: values.registrationOpensOn,
        registration_closes_on: values.registrationClosesOn,
        payment_due_on: values.paymentDueOn,
        pix_key: values.pixKey.trim(),
        equipment_requirements: values.equipmentRequirements.trim(),
        is_internal: values.isInternal,
        is_registration_closed: values.isRegistrationClosed,
        refunds_allowed: values.refundsAllowed,
        modalities: bracketSettings.modalities,
        qualification_format: bracketSettings.qualification_format,
        finals_format: bracketSettings.finals_format,
        scoring,
        arenas: bracketSettings.arenas ?? [],
        cover,
        rules,
        cancellation_policy: cancellationPolicy,
        additional_documents: additionalDocuments,
        tags,
      });
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : "";
      const mapped = createErrorKeys[code];
      setError(!mapped ? t("couldNotCreateTournament") : mapped.namespace === "staffTournament" ? tStaff(mapped.key) : t(mapped.key));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <h1>{t("createTournament")}</h1>
      <p>{t("configureDisciplinesDocumentsFormat")}</p>

      <form className="staff-tournament-form review-card staff-bracket-edit" onSubmit={submit}>
        <fieldset disabled={saving} className="staff-bracket-edit">
          <p>{tStaff("datesUseBrowserTimeZone", { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })}</p>

          <StaffTournamentAdministrativeFields values={values} onChange={setValues} />

          <StaffBracketSettings
            value={bracketSettings}
            onChange={setBracketSettings}
            disabled={saving}
          />

          <StaffTournamentCoverPanel
            className="review-card staff-tournament-documents staff-bracket-documents"
            preview={<p>{cover ? cover.name : tStaff("noCoverPublished")}</p>}
            actions={(
              <>
                {cover && (
                  <button type="button" className="staff-document-danger" onClick={() => setCover(undefined)}>
                    {tCommon("remove")}
                  </button>
                )}
                <button type="button" onClick={() => { setCoverOpen(current => !current); setCoverDraft(undefined); }}>
                  {cover ? tCommon("replace") : tCommon("uploadFile")}
                </button>
              </>
            )}
          >
            {coverOpen && (
              <div className="staff-policy-upload">
                <label>
                  {tCommon("file")}
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                    onChange={event => setCoverDraft(event.target.files?.[0])}
                  />
                </label>
                <p>PNG {tStaff("or")} JPEG · {tStaff("upTo")} 10 MiB</p>
                <div className="staff-policy-actions">
                  <button
                    type="button"
                    className="staff-primary-button"
                    disabled={!coverDraft}
                    onClick={() => {
                      if (!coverDraft) return;
                      setCover(coverDraft);
                      setCoverOpen(false);
                      setCoverDraft(undefined);
                    }}
                  >
                    {tStaff("publishCover")}
                  </button>
                  <button type="button" onClick={() => { setCoverOpen(false); setCoverDraft(undefined); }}>{tCommon("cancel")}</button>
                </div>
              </div>
            )}
          </StaffTournamentCoverPanel>

          <section className="review-card staff-tournament-documents staff-bracket-documents">
            <h2>{tCommon("tournamentDocuments")}</h2>
            <h3 className="staff-registration-documents-title">{tStaff("registrationDocuments")}</h3>
            <p>{tStaff("registrationDocumentsHelp")}</p>
            <DraftDocumentRow
              label={tCommon("tournamentRules")}
              file={rules}
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              hint={`${tStaff("pdfJpegOrPng")} · ${tStaff("upTo")} 10 MiB`}
              emptyLabel={tStaff("noFilePublished")}
              actionLabel={tCommon("uploadFile")}
              replaceLabel={tCommon("replace")}
              onSelect={setRules}
              onRemove={() => setRules(undefined)}
              confirmLabel={tStaff("publishDocument")}
              cancelLabel={tCommon("cancel")}
              fileLabel={tCommon("file")}
              removeLabel={tCommon("remove")}
            />
            <DraftDocumentRow
              label={tCommon("cancellationPolicy")}
              file={cancellationPolicy}
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              hint={`${tStaff("pdfJpegOrPng")} · ${tStaff("upTo")} 10 MiB`}
              emptyLabel={tStaff("noFilePublished")}
              actionLabel={tCommon("uploadFile")}
              replaceLabel={tCommon("replace")}
              onSelect={setCancellationPolicy}
              onRemove={() => setCancellationPolicy(undefined)}
              confirmLabel={tStaff("publishDocument")}
              cancelLabel={tCommon("cancel")}
              fileLabel={tCommon("file")}
              removeLabel={tCommon("remove")}
            />
            <StaffPolicyRow
              label={tStaff("additionalDocuments")}
              summary={additionalDocuments.length === 0 ? <p>{tStaff("noDocumentsAdded")}</p> : undefined}
              actions={<button type="button" onClick={() => setAdditionalOpen(current => !current)}>{tStaff("addDocument")}</button>}
            >
              {additionalOpen && (
                <div className="staff-policy-upload">
                  <label>
                    {tStaff("documentTitle")}
                    <input type="text" required maxLength={200} value={additionalTitle} onChange={event => setAdditionalTitle(event.target.value)} />
                  </label>
                  <label>
                    {tCommon("file")}
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                      onChange={event => setAdditionalFile(event.target.files?.[0])}
                    />
                  </label>
                  <p>{tStaff("pdfJpegOrPng")} · {tStaff("upTo")} 10 MiB</p>
                  <div className="staff-policy-actions">
                    <button type="button" className="staff-primary-button" disabled={!additionalTitle.trim() || !additionalFile} onClick={addAdditionalDocument}>{tStaff("addFile")}</button>
                    <button type="button" onClick={() => { setAdditionalOpen(false); setAdditionalTitle(""); setAdditionalFile(undefined); }}>{tCommon("cancel")}</button>
                  </div>
                </div>
              )}
              {additionalDocuments.map(document => (
                <DraftDocumentRow
                  key={`${document.title}-${document.file.name}`}
                  label={document.title}
                  file={document.file}
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  hint={`${tStaff("pdfJpegOrPng")} · ${tStaff("upTo")} 10 MiB`}
                  emptyLabel={tStaff("noFilePublished")}
                  actionLabel={tCommon("replace")}
                  replaceLabel={tCommon("replace")}
                  onSelect={file => {
                    if (!file) return;
                    setAdditionalDocuments(current => current.map(item => item === document ? { ...item, file } : item));
                  }}
                  onRemove={() => setAdditionalDocuments(current => current.filter(item => item !== document))}
                  confirmLabel={tStaff("publishDocument")}
                  cancelLabel={tCommon("cancel")}
                  fileLabel={tCommon("file")}
                  removeLabel={tCommon("remove")}
                />
              ))}
            </StaffPolicyRow>
          </section>

          {children}

          <section className="review-card staff-bracket-documents staff-tag-configuration">
            <h2>{tRegistration("tournamentTags")}</h2>
            <p>{tRegistration("configureTags")}</p>
            {tags.map(tag => (
              <StaffTagDefinition key={tag.name} name={tag.name} description={tag.eligibility_description}>
                <button type="button" onClick={() => setTags(current => current.filter(item => item !== tag))}>
                  {tRegistration("deleteTag")}
                </button>
              </StaffTagDefinition>
            ))}
            <label>
              {tRegistration("tagName")}
              <input type="text" maxLength={200} value={tagName} onChange={event => setTagName(event.target.value)} />
            </label>
            <label>
              {tRegistration("eligibilityDescription")}
              <textarea value={tagDescription} onChange={event => setTagDescription(event.target.value)} />
            </label>
            <button type="button" onClick={addTag}>{tRegistration("addTag")}</button>
          </section>

          {error && <p className="staff-bracket-warning" role="alert">{error}</p>}

          <div className="staff-tournament-save">
            <button type="button" onClick={onCancel}>{tCommon("cancel")}</button>
            <button
              type="submit"
              className="staff-primary-button"
              disabled={saving || unsupportedScoring}
              title={unsupportedScoring ? t("onlyCleanHitAndControlThree") : undefined}
            >
              {saving ? tStaff("saving") : t("createTournament")}
            </button>
          </div>
        </fieldset>
      </form>
    </>
  );
}
