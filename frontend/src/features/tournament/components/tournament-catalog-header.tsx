import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import "@/features/tournament/components/tournament-catalog.css";

export function TournamentCatalogHeader({ eyebrow, action }: { eyebrow: string; action?: ReactNode }) {
  const { t } = useTranslation("bracket");
  return (
    <header className="tournament-catalog-header">
      <div>
        <p className="tournament-catalog-eyebrow">{eyebrow}</p>
        <h1>{t("tournaments")}</h1>
        <p className="tournament-catalog-intro">{t("catalogIntro")}</p>
      </div>
      {action}
    </header>
  );
}
