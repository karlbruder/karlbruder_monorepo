import { useId } from "react";
import { useTranslation } from "react-i18next";
import "@/features/tournament/components/tournament-registration.css";

export function RegistrationEligibilityNote() {
  const id = useId();
  const { t } = useTranslation("common");
  return <div className="registration-field registration-grid-wide">
    <label htmlFor={id}>{t("categorySpecialCaseOptional")}</label>
    <textarea id={id} name="category_or_eligibility_note" rows={3} aria-describedby={`${id}-help`} />
    <span id={`${id}-help`} className="registration-help">{t("eligibilityReviewNotice")}</span>
  </div>;
}
