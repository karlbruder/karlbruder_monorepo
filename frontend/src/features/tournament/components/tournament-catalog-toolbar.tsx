import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { TournamentCatalogFilters } from "@/features/tournament/types/tournament-catalog";
import type { TournamentStatus } from "@/features/tournament/types/tournament-status";
import "@/features/tournament/components/tournament-catalog.css";

const statuses: TournamentStatus[] = ["registrationOpen", "upcoming", "future", "comingSoon", "live", "concluded", "registrationClosed"];

export function TournamentCatalogToolbar({ filters, onChange, total }: {
  filters: TournamentCatalogFilters;
  onChange: (next: TournamentCatalogFilters) => void;
  total?: number;
}) {
  const { t } = useTranslation("bracket");
  const id = useId();
  const active = Boolean(filters.search || filters.status !== "all" || filters.from || filters.until);
  return (
    <div className="tournament-catalog-toolbar">
      <div className="tournament-catalog-toolbar-main">
        <label className="tournament-catalog-status">
          <span className="visually-hidden">{t("filterTournamentStatus")}</span>
          <select value={filters.status} onChange={event => onChange({ ...filters, status: event.target.value as TournamentCatalogFilters["status"] })}>
            <option value="all">{t("allTournaments")}</option>
            {statuses.map(status => <option key={status} value={status}>{t(status)}</option>)}
          </select>
        </label>
        <label className="tournament-catalog-search">
          <span className="visually-hidden">{t("searchTournaments")}</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
          <input type="search" placeholder={t("searchTournamentsPlaceholder")} value={filters.search} onChange={event => onChange({ ...filters, search: event.target.value })} />
        </label>
      </div>
      <div className="tournament-catalog-toolbar-secondary">
        <details className="tournament-catalog-dates">
          <summary>{t("filterTournamentDates")}{(filters.from || filters.until) && <span aria-hidden="true"> ·</span>}</summary>
          <div className="tournament-catalog-date-fields">
            <label htmlFor={`${id}-from`}>{t("tournamentStartsFrom")}<input id={`${id}-from`} type="date" value={filters.from} max={filters.until || undefined} onChange={event => onChange({ ...filters, from: event.target.value })} /></label>
            <label htmlFor={`${id}-until`}>{t("tournamentStartsUntil")}<input id={`${id}-until`} type="date" value={filters.until} min={filters.from || undefined} onChange={event => onChange({ ...filters, until: event.target.value })} /></label>
          </div>
        </details>
        {active && <button className="tournament-catalog-clear" type="button" onClick={() => onChange({ search: "", status: "all", from: "", until: "" })}>{t("clearTournamentFilters")}</button>}
        {total !== undefined && <p className="tournament-catalog-count" aria-live="polite">{t("catalogResultCount", { count: total })}</p>}
      </div>
    </div>
  );
}
