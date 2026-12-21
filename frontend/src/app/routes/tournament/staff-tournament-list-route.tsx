import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useLanguage } from "@/hooks/use-language";
import { useStaffTournaments } from "@/features/tournament/hooks/use-staff-tournaments";
import { TournamentCover } from "@/features/brackets/components/tournament-cover";
import { listTournamentStatuses } from "@/features/brackets/utils/list-tournament-statuses";
import { StaffListIcon } from "@/app/routes/tournament/staff-list-icon";
import "@/app/routes/tournament/staff-tournament-list.css";
import { routes } from "@/app/routes";

export function StaffTournamentListRoute() {
  const { session } = useAuthSession();
  const { locale } = useLanguage();
  const { t } = useTranslation("staffTournaments");
  const { t: tStatus } = useTranslation("competition");
  const { t: tCommon } = useTranslation("common");
  const { t: tStaffNavigation } = useTranslation("staffNavigation");
  const [offset, setOffset] = useState(0);

  const query = useStaffTournaments(session!.user.id, offset);
  const total = query.data?.total;

  const dateFormat = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  });

  const viewerKey = `${session!.user.id}:admin`;

  return (
    <section className="staff-tournaments st-dashboard">
      <header className="st-hero">
        <div className="st-hero-copy">
          <p className="st-kicker">
            <StaffListIcon name="swords" />
            {t("competitionManagement")}
          </p>

          <h1>{tStaffNavigation("tournaments")}</h1>

          <p>
            {t("intro")}
          </p>
        </div>

        <Link
          className="st-create"
          to={routes.staffTournamentAdd}
        >
          <StaffListIcon name="plus" />
          {t("createTournament")}
        </Link>
      </header>

      <div className="st-list-heading">
        <div>
          <p className="st-section-kicker">
            {t("administration")}
          </p>
          <h2>{t("yourTournaments")}</h2>
        </div>

        {total !== undefined && (
          <span className="st-count">
            {total}{" "}
            {t("tournament", { count: total })}
          </span>
        )}
      </div>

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
          {query.data.items.length > 0 ? (
            <ul className="st-grid">
              {query.data.items.map(event => {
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

                        {!Number.isNaN(date.getTime()) && (
                          <p className="st-date">
                            <StaffListIcon name="calendar" />
                            <time dateTime={date.toISOString()}>
                              {dateFormat.format(date)}
                            </time>
                          </p>
                        )}

                        {location && <p className="st-location">{location}</p>}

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
                {t("createFirstTournament")}
              </p>
            </div>
          )}

          {(query.data.total > 20 || offset > 0) && (
            <div className="st-pagination">
              <span>
                {tCommon("page")} {Math.floor(offset / 20) + 1}{" "}
                {tCommon("of")} {Math.max(1, Math.ceil(query.data.total / 20))}
              </span>

              <div>
                <button
                  type="button"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - 20))}
                >
                  ← {tCommon("previous")}
                </button>
                <button
                  type="button"
                  disabled={offset + 20 >= query.data.total}
                  onClick={() => setOffset(offset + 20)}
                >
                  {tCommon("next")} →
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

