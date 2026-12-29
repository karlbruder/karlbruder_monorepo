import { TournamentCatalogHeader } from "@/features/tournament/components/tournament-catalog-header";
import { TournamentCatalogToolbar } from "@/features/tournament/components/tournament-catalog-toolbar";
import { TournamentCatalogPagination } from "@/features/tournament/components/tournament-catalog-pagination";
import { useTournamentCatalog } from "@/features/tournament/hooks/use-tournament-catalog";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useLanguage } from "@/hooks/use-language";
import { useStaffTournaments } from "@/features/tournament/staff/hooks/use-staff-tournaments";
import { TournamentCover } from "@/features/tournament/components/tournament-cover";
import { listTournamentStatuses } from "@/features/tournament/utils/list-tournament-statuses";
import { StaffListIcon } from "@/app/routes/staff/staff-list-icon";
import "@/app/routes/staff/staff-tournament-list.css";
import { routes } from "@/routes";

export function StaffTournamentListRoute() {
  const { session } = useAuthSession();
  const { locale } = useLanguage();
  const { t } = useTranslation("staffTournaments");
  const { t: tStatus } = useTranslation("bracket");
  const { t: tCommon } = useTranslation("common");
  const query = useStaffTournaments(session!.user.id);
  const catalog = useTournamentCatalog(query.data ?? [], `staff:${session!.user.id}`);

  const dateFormat = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  });

  const viewerKey = `${session!.user.id}:admin`;

  return (
    <section className="staff-tournaments st-dashboard">
      <TournamentCatalogHeader
        eyebrow={t("administration")}
        action={(
          <Link className="st-create" to={routes.staffTournamentAdd}>
            <StaffListIcon name="plus" />
            {t("createTournament")}
          </Link>
        )}
      />
      <TournamentCatalogToolbar
        filters={catalog.filters}
        onChange={catalog.updateFilters}
        total={query.isSuccess ? catalog.total : undefined}
      />

      {query.isLoading && (
        <div className="st-state" role="status">
          {t("loadingTournaments")}
        </div>
      )}

      {query.isError && (
        <div className="st-state st-error" role="alert">
          <p>
            {t("couldNotLoadTournaments")}
          </p>
          <button type="button" onClick={() => void query.refetch()}>
            {tCommon("retry")}
          </button>
        </div>
      )}

      {query.data && (
        <>
          {catalog.items.length > 0 ? (
            <ul className="st-grid">
              {catalog.items.map(event => {
                const date = new Date(event.starts_at);
                const title = event.name;
                const location =
                  typeof event.location === "string"
                    ? event.location.trim()
                    : "";
                const statuses = listTournamentStatuses(event);

                return (
                  <li className="st-card" key={event.id}>
                    <Link
                      className="st-card-link"
                      to={routes.staffTournamentHref(event.id)}
                      aria-labelledby={`st-title-${event.id}`}
                    >
                      <div className="st-cover">
                        <TournamentCover
                          id={event.id}
                          name={title}
                          startsAt={event.starts_at}
                          viewerKey={viewerKey}
                        />
                      </div>

                      <div className="st-card-body">
                        <div className="st-status-line">
                          {statuses.map((status) => (
                            <span key={status} className={`st-status st-status-${status}`}>
                              <span aria-hidden="true" />
                              {tStatus(status)}
                            </span>
                          ))}

                          {event.is_internal && (
                            <span className="st-internal">
                              {t("internal")}
                            </span>
                          )}
                        </div>

                        <h3 id={`st-title-${event.id}`}>{title}</h3>

                        <div className="st-card-meta">
                          {!Number.isNaN(date.getTime()) && (
                            <p className="st-date">
                              <StaffListIcon name="calendar" />
                              <time dateTime={date.toISOString()}>
                                {dateFormat.format(date)}
                              </time>
                            </p>
                          )}
                          <p className="st-location">{location || t("locationToConfirm")}</p>
                        </div>

                        <div className="st-card-action">
                          <span>
                            {t("manageTournament")}
                          </span>
                          <StaffListIcon name="arrow" />
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="st-state st-empty">
              <StaffListIcon name="swords" />
              <p>{t("noTournamentsFound")}</p>
              <p>
                {query.data.length === 0 ? t("createFirstTournament") : tStatus("checkBackOrChangeSearch")}
              </p>
            </div>
          )}

          <TournamentCatalogPagination page={catalog.page} pages={catalog.pages} onChange={catalog.setPage} />
        </>
      )}
    </section>
  );
}

