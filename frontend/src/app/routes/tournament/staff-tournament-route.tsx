import { captureSessionScope } from "@/lib/session-scope";
import { useEffect, useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useLanguage } from "@/hooks/use-language";
import {
  deleteStaffTournament,
  StaffTournamentError,
  useStaffTournament,
  useStaffTournaments
} from "@/features/tournament/api/staff-tournaments";
import { TournamentCover } from "@/features/brackets/components/tournament-cover";
import "@/app/routes/tournament/staff-tournament-list.css";
import { StaffTournamentForm, STAFF_TOURNAMENT_SAVE_SLOT_ID } from "@/features/tournament/components/staff-tournament-form";
import { TournamentProducts } from "@/features/tournament/components/tournament-products";
import { StaffTournamentDocuments } from "@/features/tournament/components/staff-tournament-documents";
import { StaffTournamentCover } from "@/features/tournament/components/staff-tournament-cover";
import { StaffTagConfiguration } from "@/features/tournament/components/tournament-tags";

function useActiveVisit() {
  const { key } = useLocation();
  const activeKey = useRef<string | null>(null);

  useEffect(() => {
    activeKey.current = key;

    return () => {
      activeKey.current = null;
    };
  }, [key]);

  return () => activeKey.current === key;
}

function StaffListIcon({
  name
}: {
  name: "plus" | "calendar" | "arrow" | "swords";
}) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {name === "plus" && <path d="M12 5v14M5 12h14" />}

      {name === "calendar" && (
        <>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 10h18" />
        </>
      )}

      {name === "arrow" && <path d="M5 12h14m-6-6 6 6-6 6" />}

      {name === "swords" && (
        <>
          <path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M3 21l3-3M10 8l5-5h6v6l-5 5M3 15l6 6M6 18l3-3" />
        </>
      )}
    </svg>
  );
}

export function StaffTournamentListRoute() {
  const { session } = useAuthSession();
  const { locale } = useLanguage();
  const { t } = useTranslation("staffTournaments");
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
          to="/staff/tournaments/create-competition"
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

                return (
                  <li className="st-card" key={event.id}>
                    <Link
                      className="st-card-link"
                      to={`/staff/tournaments/${event.id}`}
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
                          <span
                            className={`st-status ${event.is_registration_closed ? "st-closed" : "st-open"}`}
                          >
                            <span aria-hidden="true" />
                            {event.is_registration_closed
                              ? t("registrationClosed")
                              : t("registrationEnabled")}
                          </span>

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

export function StaffTournamentCreateRoute() {
  const { session } = useAuthSession();
  const { t } = useTranslation("staffTournaments");
  const { t: tCommon } = useTranslation("common");
  const navigate = useNavigate();
  const client = useQueryClient();
  const isActiveVisit = useActiveVisit();

  return (
    <section>
      <h1>{t("createTournament")}</h1>

      <StaffTournamentForm
        userId={session!.user.id}
        onSaved={(saved) => {
          void client.invalidateQueries({ queryKey: ["staff-tournaments"] });
          if (isActiveVisit()) navigate(`/staff/tournaments/${saved.id}`);
        }}
      />

      <section className="review-card staff-tournament-documents">
        <h2>{tCommon("tournamentDocuments")}</h2>
        <p>
          {t("saveToUploadDocuments")}
        </p>
      </section>
    </section>
  );
}

export function StaffTournamentDetailRoute() {
  const { tournamentId = "" } = useParams();
  const { session } = useAuthSession();
  const { t } = useTranslation("staffTournaments");
  const { t: tCommon } = useTranslation("common");
  const { t: tStaffNavigation } = useTranslation("staffNavigation");
  const navigate = useNavigate();
  const client = useQueryClient();
  const isActiveVisit = useActiveVisit();
  const visitId = useId();

  const query = useStaffTournament(session!.user.id, tournamentId, visitId);
  const missing =
    query.error instanceof StaffTournamentError && query.error.status === 404;

  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (deleting) return;

    const scope = captureSessionScope();
    setDeleting(true);
    setError("");

    try {
      await deleteStaffTournament(session!.user.id, tournamentId);
      if (!scope.isCurrent()) return;

      client.invalidateQueries({
        queryKey: ["staff-tournament", session!.user.id, tournamentId],
        refetchType: "none"
      });

      await client.invalidateQueries({ queryKey: ["staff-tournaments"] });
      if (scope.isCurrent() && isActiveVisit()) navigate("/staff/tournaments");
    } catch (caught) {
      if (!scope.isCurrent()) return;

      setError(
        caught instanceof StaffTournamentError && caught.status === 409
          ? t("cannotDeleteWithRegistrations")
          : t("couldNotDelete")
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section>
      <Link to="/staff/tournaments">← {tStaffNavigation("tournaments")}</Link>

      {query.isLoading && (
        <p role="status">
          {t("loadingTournament")}
        </p>
      )}

      {query.isError && (
        <p role="alert">
          {t("couldNotLoadTournament")}{" "}
          <button onClick={() => query.refetch()}>
            {tCommon("retry")}
          </button>
        </p>
      )}

      {query.data && !missing && (
        <>
          <h1>{t("manageTournament")}</h1>
          <p>{query.data.name}</p>

          <p>
            <Link
              className="st-manage-matches"
              to={`/staff/tournaments/${tournamentId}/competition`}
            >
              <span className="st-manage-matches-icon">
                <StaffListIcon name="swords" />
              </span>

              <span>{t("manageMatches")}</span>

              <StaffListIcon name="arrow" />
            </Link>
          </p>

          <p className="st-operations-links">
            <Link to={`/staff/tournaments/${tournamentId}/athletes`}>
              {t("manageAthletes")}
            </Link>
            {" · "}
            <Link to={`/staff/tournaments/${tournamentId}/messaging`}>
              {t("messaging")}
            </Link>
            {" · "}
            <Link to={`/staff/tournaments/${tournamentId}/waitlist`}>
              {t("waitlist")}
            </Link>
            {" · "}
            <Link to="/staff/payment-reviews">
              {t("paymentReview")}
            </Link>
          </p>

          <StaffTournamentForm
            key={query.data.id}
            userId={session!.user.id}
            event={query.data}
            saveSlotId={STAFF_TOURNAMENT_SAVE_SLOT_ID}
            onSaved={() => {
              void client.invalidateQueries({ queryKey: ["brackets-tournaments"] });
              void client.invalidateQueries({ queryKey: ["tournaments"] });
              client.invalidateQueries({ queryKey: ["staff-tournaments"] });
              client.invalidateQueries({
                queryKey: ["staff-tournament", session!.user.id, tournamentId],
                refetchType: "none"
              });
            }}
          />

          <StaffTournamentCover
            key={`cover-${query.data.id}`}
            userId={session!.user.id}
            tournamentId={query.data.id}
            fileName={typeof query.data.cover_file_name === "string" ? query.data.cover_file_name : null}
          />

          <StaffTournamentDocuments
            key={`policies-${query.data.id}`}
            userId={session!.user.id}
            tournamentId={query.data.id}
          />


          <TournamentProducts
            userId={session!.user.id}
            tournamentId={tournamentId}
          />
          <StaffTagConfiguration
            userId={session!.user.id}
            tournamentId={tournamentId}
          />


          <div className="review-card staff-delete-panel">
            {!confirming ? (
              <button
                className="staff-danger-button"
                onClick={() => setConfirming(true)}
              >
                {t("deleteTournament")}
              </button>
            ) : (
              <div>
                <p>
                  {t("deleteConfirmation")}
                </p>
                <button
                  className="staff-danger-button"
                  disabled={deleting}
                  onClick={remove}
                >
                  {t("confirmDeletion")}
                </button>
                {" "}
                <button
                  disabled={deleting}
                  onClick={() => setConfirming(false)}
                >
                  {tCommon("cancel")}
                </button>
              </div>
            )}
          </div>

          {error && <p role="alert">{error}</p>}

          <div id={STAFF_TOURNAMENT_SAVE_SLOT_ID} className="staff-tournament-save-slot" />
        </>
      )}
    </section>
  );
}
