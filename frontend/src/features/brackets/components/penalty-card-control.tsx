import { useTranslation } from "react-i18next";
import type { PenaltyColor } from "@/features/brackets/api/bracket";

const cardLabels = { white: "whiteCard", black: "blackCard", yellow: "yellowPenaltyTitle", red: "redPenaltyTitle" };

export function PenaltyCardControl({ color, value, athlete, disabled = false, onChange }: {
  color: PenaltyColor;
  value?: number;
  athlete: string;
  disabled?: boolean;
  onChange: (value: number | null) => void;
}) {
  const { t } = useTranslation("bracket");
  const title = t(cardLabels[color]);
  const hasDeduction = color === "yellow" || color === "red";
  return <div className={`bc-penalty-control bc-penalty-${color}`} role="group" aria-label={t("penaltyCardForAthlete", { card: title, athlete })}>
    <span className="bc-card-icon" title={title} aria-hidden="true">{color === "white" && <span className="bc-warning-icon" aria-hidden="true">⚠</span>}</span>
    <div className="bc-penalty-options">
      {hasDeduction ? [1, 2, 3].map(amount => <button
        type="button"
        key={amount}
        disabled={disabled}
        aria-pressed={value == null ? undefined : value === amount}
        aria-label={value == null
          ? `${t(color === "yellow" ? "issueYellowForAthlete" : "issueRedForAthlete", { athlete })}: ${t("deductionOption", { count: amount })}`
          : t("deductionOption", { count: amount })}
        onClick={() => onChange(amount)}
      >−{amount}</button>) : <button type="button" disabled={disabled} title={title} aria-label={t(color === "white" ? "issueWhiteForAthlete" : "issueBlackForAthlete", { athlete })} onClick={() => onChange(null)}>{t(color === "white" ? "whiteCard" : "disqualifyCardAction")}</button>}
    </div>
  </div>;
}
