import { useTranslation } from "react-i18next";
import type { FormEvent } from "react";

export function CompetitorImportManual({
  name,
  club,
  experience,
  disabled,
  ready,
  onNameChange,
  onClubChange,
  onExperienceChange,
  onSubmit,
}: {
  name: string;
  club: string;
  experience: string;
  disabled: boolean;
  ready: boolean;
  onNameChange: (value: string) => void;
  onClubChange: (value: string) => void;
  onExperienceChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const { t } = useTranslation("competition");

  return (
    <form className="bc-import-body" onSubmit={onSubmit}>
      <div className="bc-fields">
        <label>{t("competitorName")}
          <input required maxLength={200} value={name} disabled={disabled} onChange={event => onNameChange(event.target.value)} />
        </label>
        <label>{t("club")}
          <input required maxLength={200} value={club} disabled={disabled} onChange={event => onClubChange(event.target.value)} />
        </label>
        <label>{t("yearsOfExperienceOptional")}
          <input type="number" min={0} max={100} step={1} value={experience}
            placeholder={t("yearsExample")} disabled={disabled}
            onChange={event => onExperienceChange(event.target.value)} />
        </label>
      </div>
      <div className="bc-import-actions">
        <button type="submit" className="bc-primary" disabled={!ready || !name.trim() || !club.trim()}>
          {t("addCompetitor")}
        </button>
      </div>
    </form>
  );
}
