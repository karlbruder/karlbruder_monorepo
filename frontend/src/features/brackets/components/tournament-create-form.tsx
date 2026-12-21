import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import "@/features/tournament/components/staff-bracket-settings.css";
import "@/features/tournament/components/tournament-documents.css";
import {
  StaffBracketSettings,
  bracketSettingsError,
  emptyBracketSettings,
  type BracketSettings,
} from "@/features/tournament/components/staff-bracket-settings";
import {
  DEFAULT_SCORING,
  isScoringSupported,
} from "@/features/brackets/components/scoring-settings";
import { tournamentPolicies } from "@/features/tournament/utils/tournament-policies";

const maxFileBytes = 10 * 1024 * 1024;
const coverTypes = ["image/png", "image/jpeg"];
const documentTypes = ["application/pdf", "image/png", "image/jpeg"];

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
  competitor_capacity: number | null;
  registration_opens_on: string;
  registration_closes_on: string;
  payment_due_on: string;
  pix_key: string;
  equipment_requirements: string;
  is_internal: boolean;
  is_registration_closed: boolean;
  refunds_allowed: boolean;
  modalities: BracketSettings["modalities"];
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
    <section className="staff-policy-row" aria-labelledby={`${inputId}-title`}>
      <div className="staff-policy-heading">
        <div>
          <h3 id={`${inputId}-title`}>{label}</h3>
          <p>{file ? file.name : emptyLabel}</p>
        </div>
        <div className="staff-policy-actions">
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
        </div>
      </div>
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
    </section>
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

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [location, setLocation] = useState("");
  const [schedule, setSchedule] = useState("");
  const [capacity, setCapacity] = useState("");
  const [registrationOpens, setRegistrationOpens] = useState("");
  const [registrationCloses, setRegistrationCloses] = useState("");
  const [paymentDue, setPaymentDue] = useState("");
  const [pixKey, setPixKey] = useState("");
  const [equipment, setEquipment] = useState("");
  const [internal, setInternal] = useState(false);
  const [registrationClosed, setRegistrationClosed] = useState(false);
  const [refundsAllowed, setRefundsAllowed] = useState(false);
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

  const scoring = bracketSettings.scoring ?? DEFAULT_SCORING;
  const unsupportedScoring = !isScoringSupported(scoring);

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

    if (!name.trim()) {
      setError(t("enterTournamentName"));
      return;
    }
    if (!start) {
      setError(t("enterTournamentDates"));
      return;
    }
    if (end && end < start) {
      setError(t("endDateBeforeStart"));
      return;
    }
    if (registrationOpens && registrationCloses && registrationCloses < registrationOpens) {
      setError(t("registrationCloseBeforeOpen"));
      return;
    }

    const participantCapacity = capacity.trim() ? Number(capacity) : null;
    if (participantCapacity != null && (!Number.isSafeInteger(participantCapacity) || participantCapacity < 0)) {
      setError(t("enterValidCapacity"));
      return;
    }

    const settingsError = bracketSettingsError(bracketSettings, tStaff);
    if (settingsError) {
      setError(settingsError);
      return;
    }
    if (unsupportedScoring) {
      setError(t("onlyCleanHitAndControlThree"));
      return;
    }
    if (refundsAllowed && !cancellationPolicy) {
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
        name: name.trim(),
        slug: slug.trim(),
        description: description.trim(),
        starts_on: start,
        ends_on: end,
        location: location.trim(),
        schedule: schedule.trim(),
        competitor_capacity: participantCapacity,
        registration_opens_on: registrationOpens,
        registration_closes_on: registrationCloses,
        payment_due_on: paymentDue,
        pix_key: pixKey.trim(),
        equipment_requirements: equipment.trim(),
        is_internal: internal,
        is_registration_closed: registrationClosed,
        refunds_allowed: refundsAllowed,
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

          <section className="staff-bracket-panel">
            <h2>{tStaff("administrativeSettings")}</h2>
            <div className="staff-form-grid">
              <label className="staff-field-wide">
                {tStaff("name")}
                <input required type="text" maxLength={200} value={name} onChange={event => setName(event.target.value)} />
              </label>
              <label>
                {tStaff("slug")}
                <input type="text" maxLength={100} value={slug} onChange={event => setSlug(event.target.value)} />
              </label>
              <label className="staff-field-wide">
                {tStaff("description")}
                <textarea value={description} onChange={event => setDescription(event.target.value)} />
              </label>
              <label>
                {tStaff("startsAt")}
                <input required type="date" value={start} onChange={event => setStart(event.target.value)} />
              </label>
              <label>
                {tStaff("endsAt")}
                <input type="date" min={start || undefined} value={end} onChange={event => setEnd(event.target.value)} />
              </label>
              <label>
                {tStaff("location")}
                <input type="text" maxLength={300} value={location} onChange={event => setLocation(event.target.value)} />
              </label>
              <label className="staff-field-wide">
                {tStaff("schedule")}
                <textarea value={schedule} onChange={event => setSchedule(event.target.value)} />
              </label>
              <label>
                {tStaff("competitorCapacityField")}
                <input type="number" min={0} step={1} value={capacity} onChange={event => setCapacity(event.target.value)} />
              </label>
              <label>
                {tStaff("paymentDeadline")}
                <input type="date" value={paymentDue} onChange={event => setPaymentDue(event.target.value)} />
              </label>
              <label>
                {tStaff("registrationOpensOn")}
                <input type="date" value={registrationOpens} onChange={event => setRegistrationOpens(event.target.value)} />
              </label>
              <label>
                {tStaff("registrationClosesOn")}
                <input type="date" min={registrationOpens || undefined} value={registrationCloses} onChange={event => setRegistrationCloses(event.target.value)} />
              </label>
              <label>
                {tStaff("pixKey")}
                <input type="text" maxLength={512} value={pixKey} onChange={event => setPixKey(event.target.value)} />
              </label>
              <label className="staff-field-wide">
                {tStaff("requiredEquipment")}
                <textarea value={equipment} onChange={event => setEquipment(event.target.value)} />
              </label>
            </div>
            <div className="staff-tournament-options">
              <label className="review-check">
                <input type="checkbox" checked={internal} onChange={event => setInternal(event.target.checked)} />{" "}
                {tStaff("internalTournament")}
              </label>
              <label className="review-check">
                <input type="checkbox" checked={registrationClosed} onChange={event => setRegistrationClosed(event.target.checked)} />{" "}
                {tStaff("registrationClosed")}
              </label>
              <label className="review-check">
                <input type="checkbox" checked={refundsAllowed} onChange={event => setRefundsAllowed(event.target.checked)} />{" "}
                {tStaff("allowRefunds")}
              </label>
            </div>
          </section>

          <StaffBracketSettings
            value={bracketSettings}
            onChange={setBracketSettings}
            disabled={saving}
          />

          <section className="review-card staff-tournament-documents staff-bracket-documents">
            <h2>{tStaff("tournamentCover")}</h2>
            <p>{tStaff("coverHelp")}</p>
            <p>{cover ? cover.name : tStaff("noCoverPublished")}</p>
            <div className="staff-policy-actions">
              {cover && (
                <button type="button" className="staff-document-danger" onClick={() => setCover(undefined)}>
                  {tCommon("remove")}
                </button>
              )}
              <button type="button" onClick={() => { setCoverOpen(current => !current); setCoverDraft(undefined); }}>
                {cover ? tCommon("replace") : tCommon("uploadFile")}
              </button>
            </div>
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
          </section>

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
            <section className="staff-policy-row">
              <div className="staff-policy-heading">
                <div>
                  <h3>{tStaff("additionalDocuments")}</h3>
                  {additionalDocuments.length === 0 && <p>{tStaff("noDocumentsAdded")}</p>}
                </div>
                <div className="staff-policy-actions">
                  <button type="button" onClick={() => setAdditionalOpen(current => !current)}>{tStaff("addDocument")}</button>
                </div>
              </div>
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
            </section>
          </section>

          {children}

          <section className="review-card staff-bracket-documents staff-tag-configuration">
            <h2>{tRegistration("tournamentTags")}</h2>
            <p>{tRegistration("configureTags")}</p>
            {tags.map(tag => (
              <div className="tag-definition" key={tag.name}>
                <strong>{tag.name}</strong>
                <p>{tag.eligibility_description}</p>
                <button type="button" onClick={() => setTags(current => current.filter(item => item !== tag))}>
                  {tRegistration("deleteTag")}
                </button>
              </div>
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
