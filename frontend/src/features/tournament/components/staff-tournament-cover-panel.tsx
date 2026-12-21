import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import "@/features/tournament/components/tournament-documents.css";

export function StaffTournamentCoverPanel({
  className = "review-card staff-tournament-documents",
  preview,
  actions,
  children,
}: {
  className?: string;
  preview: ReactNode;
  actions: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation("staffTournament");
  const titleId = `${useId()}-title`;

  return (
    <section className={className} aria-labelledby={titleId}>
      <h2 id={titleId}>{t("tournamentCover")}</h2>
      <p>{t("coverHelp")}</p>
      {preview}
      <div className="staff-policy-actions">{actions}</div>
      {children}
    </section>
  );
}
