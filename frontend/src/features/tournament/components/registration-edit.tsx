import { useTranslation } from "react-i18next";
import { useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { RegistrationRequestError, updateRegistrationDetails } from "@/features/tournament/api/registrations";
import { cancelRegistration } from "@/features/tournament/api/registration-refunds";
import { TournamentDocumentButton } from "@/features/tournament/components/tournament-document-button";
import { RegistrationTags } from "@/features/tournament/components/registration-tags";
import { captureSessionScope } from "@/lib/session-scope";
import type { OwnerRegistration } from "@/features/tournament/api/registrations";
import type { Tournament } from "@/features/tournament/api/tournament-event";
import type { registrationTranslations } from "@/locales/registration";
import { routes } from "@/routes";

type RegistrationKey = keyof typeof registrationTranslations.pt;
type Field = { key: string; labelKey: RegistrationKey; type?: string; required?: boolean };
const personal: Field[] = [
  { key: "full_name", labelKey: "fullName", required: true },
  { key: "social_name", labelKey: "socialName" },
  { key: "email", labelKey: "registrationEmail", type: "email", required: true },
  { key: "phone", labelKey: "phone", required: true },
  { key: "identity_document_number", labelKey: "documentNumber", required: true },
  { key: "birth_date", labelKey: "dateOfBirth", type: "date", required: true },
  { key: "country", labelKey: "country", required: true },
  { key: "city", labelKey: "city", required: true },
  { key: "state_or_province", labelKey: "stateOrProvince" },
];
const experience: Field[] = [
  { key: "hema_experience_description", labelKey: "hemaPracticeDuration" },
  { key: "hema_started_year", labelKey: "hemaStartYear", type: "number" },
  { key: "previous_tournament_count", labelKey: "previousTournaments", type: "number", required: true },
  { key: "club", labelKey: "club" },
  { key: "instructor_name", labelKey: "instructor" },
  { key: "hema_ratings_reference", labelKey: "hemaRatingsReference" },
  { key: "category_or_eligibility_note", labelKey: "categoryOrSpecialCase" },
];
const emergency: Field[] = [
  { key: "emergency_contact_name", labelKey: "emergencyContact", required: true },
  { key: "emergency_contact_phone", labelKey: "emergencyContactPhone", required: true },
];
const allFields = [...personal, ...experience, ...emergency];

export function RegistrationEdit({ registration, tournament, user, onBack, onSaved, staff = false }: {
  registration: OwnerRegistration; tournament: Tournament; user: User;
  onBack?: () => void; onSaved: () => void; staff?: boolean;
}) {
  const { t } = useTranslation("registration");
  const { t: tCommon } = useTranslation("common");
  const record = registration as unknown as Record<string, unknown>;
  const [values, setValues] = useState(() => Object.fromEntries([...allFields.map(field => field.key), "identity_document_type", "handedness"].map(key => [key, String(record[key] ?? "")])));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<RegistrationKey | "">("");
  const [saved, setSaved] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelPending, setCancelPending] = useState(false);
  const [cancelError, setCancelError] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const today = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const tagsClosed = tournament.is_registration_closed || !tournament.registration_opens_on || !tournament.registration_closes_on || today < tournament.registration_opens_on || today > tournament.registration_closes_on;
  function field(item: Field) {
    return <div className="registration-field" key={item.key}><label htmlFor={`edit-${item.key}`}>{t(item.labelKey)}{item.required ? " *" : ""}</label><input id={`edit-${item.key}`} type={item.type ?? "text"} min={item.type === "number" ? (item.key === "hema_started_year" ? 1 : 0) : undefined} required={item.required} value={values[item.key]} onChange={event => { setSaved(false); setValues(current => ({ ...current, [item.key]: event.target.value })); }} /></div>;
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (pending) return;
    if (!values.hema_experience_description.trim() && !values.hema_started_year) { setError("enterPracticeDurationOrStartYear"); return; }
    setPending(true); setError(""); setSaved(false);
    const payload: Record<string, string | number | null> = {};
    for (const item of allFields) {
      const value = values[item.key].trim();
      payload[item.key] = !value ? null : item.type === "number" ? Number(value) : value;
    }
    payload.identity_document_type = values.identity_document_type;
    payload.handedness = values.handedness || null;
    const scope = captureSessionScope();
    try {
      await updateRegistrationDetails(tournament.id, registration.registration_number, user.id, payload);
      if (!scope.isCurrent()) return;
      setSaved(true); onSaved();
    } catch (caught) { if (scope.isCurrent()) setError(caught instanceof RegistrationRequestError && caught.status === 409 ? "registrationDetailsConflict" : "couldNotSaveRegistrationDetails"); }
    finally { setPending(false); }
  }
  async function cancel() {
    if (cancelPending) return;
    setCancelPending(true); setCancelError(false);
    const scope = captureSessionScope();
    try {
      await cancelRegistration(user.id, tournament.id, registration.registration_number);
      if (!scope.isCurrent()) return;
      setCancelled(true); setConfirmCancel(false); onSaved();
    } catch {
      if (scope.isCurrent()) { setCancelError(true); onSaved(); }
    } finally { setCancelPending(false); }
  }
  const editForm = <form onSubmit={submit}>
      <section className="registration-card"><h3>{t("personalDetails")}</h3><div className="registration-grid">{personal.map(field)}<div className="registration-field"><label htmlFor="edit-document">{t("identityDocument")} *</label><select id="edit-document" value={values.identity_document_type} onChange={event => setValues(current => ({ ...current, identity_document_type: event.target.value }))}><option value="cpf">CPF</option><option value="passport">{t("passport")}</option></select></div></div></section>
      <section className="registration-card"><h3>{t("experienceAndTeam")}</h3><div className="registration-grid">{experience.map(field)}<div className="registration-field"><label htmlFor="edit-handedness">{t("handedness")}</label><select id="edit-handedness" value={values.handedness} onChange={event => setValues(current => ({ ...current, handedness: event.target.value }))}><option value="">{t("notSpecified")}</option><option value="right">{t("rightHanded")}</option><option value="left">{t("leftHanded")}</option><option value="ambidextrous">{t("ambidextrous")}</option></select></div></div></section>
      <section className="registration-card"><h3>{t("emergencyContact")}</h3><div className="registration-grid">{emergency.map(field)}</div></section>
      {error && <p role="alert">{t(error)}</p>}{saved && <p role="status">{t("registrationDetailsSaved")}</p>}
      <button className="registration-submit" type="submit" disabled={pending}>{t("saveChanges")}</button>
    </form>;
  return <div className="registration-edit">
    {staff ? <details className="staff-record-panel record-edit-details">
      <summary>{t("editAthleteDetails")}</summary>
      <p className="muted">{t("correctionsKeepOwner")}</p>
      {editForm}
    </details> : <>
      <button type="button" onClick={onBack}>← {t("followRegistration")}</button>
      <h2>{t("myRegistrationDetails")}</h2>
      <p>{t("correctionsKeepOwner")}</p>
      {registration.product_name && <p>{tCommon("registrationType")}: {registration.product_name}</p>}
      {editForm}
    </>}
    <RegistrationTags userId={user.id} tournamentId={tournament.id} number={registration.registration_number} staff={staff} closed={!staff && tagsClosed} />
    {staff && <section className="registration-card"><h2>{t("participationManagement")}</h2>
      {cancelled || registration.registration_status === "cancelled" ? <p role="status">{t("registrationCancelled")}</p> : confirmCancel ? <>
        <p>{t("cancellationReleasesSeat")}</p>
        <p>{tournament.refunds_allowed ? t("verifiedPaymentCreatesRefund") : t("tournamentDoesNotAllowRefunds")}</p>
        {cancelError && <p role="alert">{t("couldNotCancelRegistration")}</p>}
        <button type="button" className="registration-danger" disabled={cancelPending} onClick={() => void cancel()}>{t("confirmCancellation")}</button>{" "}<button type="button" disabled={cancelPending} onClick={() => { setConfirmCancel(false); setCancelError(false); }}>{t("keepRegistration")}</button>
      </> : <button type="button" className="registration-danger" onClick={() => setConfirmCancel(true)}>{t("cancelParticipation")}</button>}
    </section>}
    {!staff && <details className="registration-card"><summary>{t("reviewMyDeclarations")}</summary><p>{t("recordedDeclarationsRemain")}</p><ul>{[
      ["declares_truthful_information", t("truthfulInformation")],
      ["declares_has_required_equipment", tCommon("requiredEquipment")],
      ["declares_physically_fit", t("physicalFitness")],
      ["accepts_rules", tCommon("tournamentRules")],
      ["accepts_data_processing", t("dataProcessing")],
      ["acknowledges_inherent_risks", t("acknowledgmentOfRisks")],
      ["accepts_cancellation_policy", tCommon("cancellationPolicy")],
     ].map(([key, label]) => <li key={key}>{label}: {record[key] ? t("accepted") : t("notAccepted")}</li>)}</ul>
      {([
        ["rules", registration.rules_version_id, t("acceptedTournamentRules")],
        ["cancellation_policy", registration.cancellation_policy_version_id, t("acceptedCancellationPolicy")],
      ] as const).map(([purpose, versionId, label]) => versionId != null && (
        <TournamentDocumentButton key={`${purpose}-${versionId}`} label={label} tournamentId={tournament.id}
          purpose={purpose} versionId={versionId} userId={user.id} />
      ))}
      <p>{t("contactOrganizersAboutDeclarations")}<a href="mailto:suporte@karlbruder.com">suporte@karlbruder.com</a>.</p>
      <p>{t("personalDataRequestsSee")}<a href={routes.privacy}>{tCommon("privacyPolicy")}</a>.</p>
    </details>}
  </div>;
}
