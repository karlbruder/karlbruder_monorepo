import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/page-header";
import "@/features/tournament/components/tournament-catalog.css";

export function TournamentCatalogHeader({ eyebrow, action }: { eyebrow: string; action?: ReactNode }) {
  const { t } = useTranslation("bracket");
  return <PageHeader eyebrow={eyebrow} title={t("tournaments")} action={action}>
    <p>{t("catalogIntro")}</p>
  </PageHeader>;
}
