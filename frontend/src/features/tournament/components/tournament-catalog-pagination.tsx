import { useTranslation } from "react-i18next";
import "@/features/tournament/components/tournament-catalog.css";

export function TournamentCatalogPagination({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  const { t } = useTranslation("common");
  if (pages <= 1) return null;
  return (
    <nav className="tournament-catalog-pagination" aria-label={t("page")}>
      <span>{t("page")} {page + 1} {t("of")} {pages}</span>
      <div>
        <button type="button" disabled={page === 0} onClick={() => onChange(page - 1)}>← {t("previous")}</button>
        <button type="button" disabled={page + 1 >= pages} onClick={() => onChange(page + 1)}>{t("next")} →</button>
      </div>
    </nav>
  );
}
