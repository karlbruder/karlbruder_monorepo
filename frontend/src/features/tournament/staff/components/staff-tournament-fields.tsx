import { useTranslation } from "react-i18next";
import { staffTournamentAdministrativeFields } from "@/features/tournament/staff/utils/staff-tournament-field-model";
import type { StaffTournamentFieldValues } from "@/features/tournament/staff/types/staff-tournament-fields";

export function StaffTournamentAdministrativeFields({
  values,
  multipleDisciplines,
  onChange,
}: {
  values: StaffTournamentFieldValues;
  multipleDisciplines?: boolean;
  onChange: (values: StaffTournamentFieldValues) => void;
}) {
  const { t } = useTranslation("staffTournament");

  function update<Key extends keyof StaffTournamentFieldValues>(key: Key, value: StaffTournamentFieldValues[Key]) {
    onChange({ ...values, [key]: value });
  }

  return (
    <section className="staff-bracket-panel">
      <h2>{t("administrativeSettings")}</h2>
      <div className="staff-form-grid">
        {staffTournamentAdministrativeFields.filter(field => !multipleDisciplines || field.key !== "competitorCapacity").map(field => (
          <label key={field.key} className={field.wide || field.multiline || field.key === "name" ? "staff-field-wide" : undefined}>
            {t(field.labelKey)}
            {field.multiline ? (
              <textarea
                value={values[field.key]}
                onChange={event => update(field.key, event.target.value)}
              />
            ) : (
              <input
                type={field.type ?? "text"}
                required={field.required}
                maxLength={field.maxLength}
                min={field.type === "number" ? 0 : field.minFrom ? values[field.minFrom] || undefined : undefined}
                step={field.type === "number" ? 1 : undefined}
                value={values[field.key]}
                onChange={event => update(field.key, event.target.value)}
              />
            )}
          </label>
        ))}
      </div>
      <div className="staff-tournament-options">
        <label className="review-check">
          <input type="checkbox" checked={values.isInternal} onChange={event => update("isInternal", event.target.checked)} />{" "}
          {t("internalTournament")}
        </label>
        <label className="review-check">
          <input type="checkbox" checked={values.isRegistrationClosed} onChange={event => update("isRegistrationClosed", event.target.checked)} />{" "}
          {t("registrationClosed")}
        </label>
        <label className="review-check">
          <input type="checkbox" checked={values.refundsAllowed} onChange={event => update("refundsAllowed", event.target.checked)} />{" "}
          {t("allowRefunds")}
        </label>
      </div>
    </section>
  );
}
