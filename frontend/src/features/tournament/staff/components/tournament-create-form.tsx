import { TournamentPageHeader } from "@/features/tournament/components/tournament-page-header";
import { useState, type FormEvent, type ReactNode } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import "@/features/tournament/staff/components/staff-bracket-settings.css";
import "@/features/tournament/components/tournament-documents.css";
import { StaffBracketSettings } from "@/features/tournament/staff/components/staff-bracket-settings";
import type { AdditionalDocumentDraft, TournamentDraft, TournamentTagDraft } from "@/features/tournament/staff/types/tournament-draft";
import { withDisciplineCapacity, preserveDisciplineSettings, bracketSettingsError, emptyBracketSettings } from "@/features/tournament/staff/utils/staff-bracket-settings";
import { staffScoringIsSupported } from "@/features/tournament/staff/utils/staff-bracket-scoring";
import { StaffTournamentAdministrativeFields } from "@/features/tournament/staff/components/staff-tournament-fields";
import { emptyStaffTournamentFieldValues } from "@/features/tournament/staff/utils/staff-tournament-field-model";
import type { StaffTournamentFieldValues } from "@/features/tournament/staff/types/staff-tournament-fields";
import { AdditionalDocumentDraftPanel } from "@/features/tournament/staff/components/additional-document-draft";
import { DraftCoverPicker } from "@/features/tournament/staff/components/draft-cover-picker";
import { DraftDocumentRow } from "@/features/tournament/staff/components/draft-document-row";
import { DraftTagConfiguration } from "@/features/tournament/staff/components/draft-tag-configuration";
import type { BracketSettings } from "@/features/tournament/api/schemas";

const maxFileBytes = 10 * 1024 * 1024;
const coverTypes = ["image/png", "image/jpeg"];
const documentTypes = ["application/pdf", "image/png", "image/jpeg"];

type Props = {
  onSubmit: (draft: TournamentDraft) => Promise<void>;
  onCancel: () => void;
  children?: ReactNode;
};

const createErrorKeys: Record<string, { namespace: "bracket" | "staffTournament"; key: string }> = {
  access_denied: { namespace: "bracket", key: "accessDeniedStaff" },
  invalid_file_size: { namespace: "bracket", key: "invalidFileSize" },
  invalid_file_name: { namespace: "bracket", key: "invalidFileName" },
  invalid_products: { namespace: "bracket", key: "invalidProducts" },
  product_unavailable: { namespace: "bracket", key: "productUnavailable" },
  unsupported_bracket_format: { namespace: "bracket", key: "selectSwissAndRoundRobin" },
  unsupported_scoring_method: { namespace: "bracket", key: "onlyCleanScoring" },
  unsupported_control_points: { namespace: "bracket", key: "selectControlPointsOfThree" },
  refunds_require_policy: { namespace: "staffTournament", key: "publishCancellationPolicyBeforeRefunds" },
  slug_in_use: { namespace: "staffTournament", key: "slugInUse" },
};

function fileError(file: File, allowedTypes: string[], t: TFunction<"bracket">, label: string) {
  if (!file.size || file.size > maxFileBytes) return t("fileTooLarge", { label });
  if ([...file.name].length > 255) return t("invalidFileName");
  if (!allowedTypes.includes(file.type)) return t("invalidFileFormat", { label });
  return "";
}

export function TournamentCreateForm({
  onSubmit,
  onCancel,
  children,
}: Props) {
  const { t } = useTranslation("bracket");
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
        registration_opens_on: values.registrationOpensOn,
        registration_closes_on: values.registrationClosesOn,
        payment_due_on: values.paymentDueOn,
        pix_key: values.pixKey.trim(),
        equipment_requirements: values.equipmentRequirements.trim(),
        is_internal: values.isInternal,
        is_registration_closed: values.isRegistrationClosed,
        refunds_allowed: values.refundsAllowed,
        avoid_club_opponents: bracketSettings.avoid_club_opponents,
        avoid_club_judges: bracketSettings.avoid_club_judges,
        disciplines: withDisciplineCapacity(bracketSettings.disciplines, participantCapacity),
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
      <TournamentPageHeader eyebrow={t("administration")} title={t("createTournament")}>
        <p>{t("configureDisciplinesDocumentsFormat")}</p>
      </TournamentPageHeader>

      <form className="staff-tournament-form review-card staff-bracket-edit" onSubmit={submit}>
        <fieldset disabled={saving} className="staff-bracket-edit">
          <p>{tStaff("datesUseBrowserTimeZone", { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })}</p>

          <StaffTournamentAdministrativeFields multipleDisciplines={(bracketSettings?.disciplines.length ?? 0) > 1} values={values} onChange={setValues} />

          <StaffBracketSettings
            value={bracketSettings}
            onChange={next => {
              const { settings, capacity } = preserveDisciplineSettings(bracketSettings, next, values.competitorCapacity);
              setBracketSettings(settings);
              if (capacity !== values.competitorCapacity) setValues({ ...values, competitorCapacity: capacity });
            }}
            disabled={saving}
          />

          <DraftCoverPicker
            cover={cover}
            coverOpen={coverOpen}
            coverDraft={coverDraft}
            onCoverChange={setCover}
            onOpenChange={setCoverOpen}
            onDraftChange={setCoverDraft}
          />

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
            <AdditionalDocumentDraftPanel
              documents={additionalDocuments}
              open={additionalOpen}
              title={additionalTitle}
              file={additionalFile}
              onOpenChange={setAdditionalOpen}
              onTitleChange={setAdditionalTitle}
              onFileChange={setAdditionalFile}
              onAdd={addAdditionalDocument}
              onReplace={(document, file) => setAdditionalDocuments(current => current.map(item => item === document ? { ...item, file } : item))}
              onRemove={document => setAdditionalDocuments(current => current.filter(item => item !== document))}
            />
          </section>

          {children}

          <DraftTagConfiguration
            tags={tags}
            tagName={tagName}
            tagDescription={tagDescription}
            onTagNameChange={setTagName}
            onTagDescriptionChange={setTagDescription}
            onAdd={addTag}
            onRemove={tag => setTags(current => current.filter(item => item !== tag))}
          />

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
