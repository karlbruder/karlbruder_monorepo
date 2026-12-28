import { useTranslation } from "react-i18next";
import { useState, type FormEvent } from "react";
import { RegistrationRequestError, updateRegistrationDetails } from "@/features/tournament/api/registrations";
import { captureSessionScope } from "@/lib/session-scope";
import type { registrationTranslations } from "@/locales/registration";
import type { OwnerRegistration } from "@/features/tournament/api/schemas";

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

export function RegistrationDetailsForm({ registration, tournamentId, userId, onSaved }: {
  registration: OwnerRegistration; tournamentId: number; userId: string; onSaved: () => void;
}) {
  const { t } = useTranslation("registration");
  const record = registration as unknown as Record<string, unknown>;
  const [values, setValues] = useState(() => Object.fromEntries([...allFields.map(field => field.key), "identity_document_type", "handedness"].map(key => [key, String(record[key] ?? "")])));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<RegistrationKey | "">("");
  const [saved, setSaved] = useState(false);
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
      await updateRegistrationDetails(tournamentId, registration.registration_number, userId, payload);
      if (!scope.isCurrent()) return;
      setSaved(true); onSaved();
    } catch (caught) { if (scope.isCurrent()) setError(caught instanceof RegistrationRequestError && caught.status === 409 ? "registrationDetailsConflict" : "couldNotSaveRegistrationDetails"); }
    finally { setPending(false); }
  }
  return <form onSubmit={submit}>
      <section className="registration-card"><h3>{t("personalDetails")}</h3><div className="registration-grid">{personal.map(field)}<div className="registration-field"><label htmlFor="edit-document">{t("identityDocument")} *</label><select id="edit-document" value={values.identity_document_type} onChange={event => setValues(current => ({ ...current, identity_document_type: event.target.value }))}><option value="cpf">CPF</option><option value="passport">{t("passport")}</option></select></div></div></section>
      <section className="registration-card"><h3>{t("experienceAndTeam")}</h3><div className="registration-grid">{experience.map(field)}<div className="registration-field"><label htmlFor="edit-handedness">{t("handedness")}</label><select id="edit-handedness" value={values.handedness} onChange={event => setValues(current => ({ ...current, handedness: event.target.value }))}><option value="">{t("notSpecified")}</option><option value="right">{t("rightHanded")}</option><option value="left">{t("leftHanded")}</option><option value="ambidextrous">{t("ambidextrous")}</option></select></div></div></section>
      <section className="registration-card"><h3>{t("emergencyContact")}</h3><div className="registration-grid">{emergency.map(field)}</div></section>
      {error && <p role="alert">{t(error)}</p>}{saved && <p role="status">{t("registrationDetailsSaved")}</p>}
      <button className="registration-submit" type="submit" disabled={pending}>{t("saveChanges")}</button>
    </form>;
}
