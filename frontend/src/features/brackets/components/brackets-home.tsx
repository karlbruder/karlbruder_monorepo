import { useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { routes } from "@/app/routes";

import { useLanguage } from "@/hooks/use-language";

import { getTournaments } from "@/features/brackets/api/brackets";
import "@/features/brackets/styles/brackets.css";
import { EsgriminhoGame } from "@/features/brackets/components/esgriminho-game";
import { TournamentCover } from "@/features/brackets/components/tournament-cover";
import { listTournamentStatuses, tournamentStatusRank } from "@/features/brackets/utils/list-tournament-statuses";
import { tournamentDisplayName } from "@/features/brackets/utils/tournament-display-name";

const mascotSrc = "/images/esgriminho_dancing.gif";

type FallingMascot = {
  id: number;
  x: number;
  size: number;
  duration: number;
  drift: number;
  rotation: number;
};

function EsgriminhoRain() {
  const { t } = useTranslation("competition");
  const [falling, setFalling] = useState<FallingMascot[]>([]);
  const nextId = useRef(0);
  const clicks = useRef(0);
  const [gameOpen, setGameOpen] = useState(false);

  function makeItRain() {
    clicks.current += 1;
    if (clicks.current === 50) {
      clicks.current = 0;
      setFalling([]);
      setGameOpen(true);
      return;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const mascot: FallingMascot = {
      id: nextId.current++,
      x: 5 + Math.random() * 90,
      size: 65 + Math.random() * 65,
      duration: 2.8 + Math.random() * 2.7,
      drift: (Math.random() - 0.5) * 100,
      rotation: (Math.random() - 0.5) * 80,
    };

    // Keep the effect lightweight even when the button is clicked rapidly.
    setFalling((current) => [...current.slice(-39), mascot]);
  }

  const label = t("makeEsgriminhoRain");

  return (
    <>
      <div className="brackets-mascot-rain" aria-hidden="true">
        {falling.map((mascot) => (
          <img
            key={mascot.id}
            className="brackets-mascot-drop"
            src={mascotSrc}
            alt=""
            draggable={false}
            style={{
              "--drop-x": `${mascot.x}%`,
              "--drop-size": `${mascot.size}px`,
              "--drop-duration": `${mascot.duration}s`,
              "--drop-drift": `${mascot.drift}px`,
              "--drop-rotation": `${mascot.rotation}deg`,
            } as CSSProperties}
            onAnimationEnd={() =>
              setFalling((current) =>
                current.filter((item) => item.id !== mascot.id)
              )
            }
          />
        ))}
      </div>

      <button
        type="button"
        className="brackets-mascot"
        onClick={makeItRain}
        aria-label={label}
        title={label}
      >
        <picture>
          <source media="(prefers-reduced-motion: reduce)" srcSet="/images/esgriminho_still.png" />
          <img src={mascotSrc} alt="" draggable={false} />
        </picture>
      </button>
      {gameOpen && <EsgriminhoGame onClose={() => setGameOpen(false)} />}
    </>
  );
}

export function BracketsHome({
  authReady,
  viewerId,
  viewerRole,
}: {
  authReady: boolean;
  viewerId?: string;
  viewerRole?: string;
}) {
  const { locale } = useLanguage();
  const { t } = useTranslation("competition");

  const [search, setSearch] = useState("");

  const query = useQuery({
    queryKey: [
      "brackets-tournaments",
      viewerId,
      viewerRole
    ],
    queryFn: ({ signal }) => getTournaments(signal),
    enabled: authReady,
  });

  const tournaments = (query.data ?? [])
    .filter((event) =>
      tournamentDisplayName(event.name, event.starts_at).toLowerCase().includes(
        search.trim().toLowerCase()
      )
    )
    .sort((left, right) => {
      const leftStatuses = listTournamentStatuses(left);
      const rightStatuses = listTournamentStatuses(right);
      const rankDifference = tournamentStatusRank(leftStatuses) - tournamentStatusRank(rightStatuses);
      if (rankDifference !== 0) return rankDifference;
      const difference = new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime();
      return leftStatuses.includes("concluded") ? -difference : difference;
    });

  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString(
      locale,
      {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "America/Sao_Paulo",
      }
    );

  return (
    <main className="brackets-page">
      <div className="brackets-container">

        <h1 className="visually-hidden">{t("tournaments")}</h1>

        {/* SEARCH */}

        <input
          type="search"
          className="brackets-search"
          aria-label={t("searchTournaments")}
          placeholder={t("searchTournamentsPlaceholder")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        {/* LOADING AND ERROR */}

        {(!authReady || query.isLoading) && (
          <p role="status">
            {t("loadingTournaments")}
          </p>
        )}

        {query.isError && (
          <div role="alert" className="brackets-empty">
            <p>
              {t("couldNotLoadTournaments")}
            </p>
            <button onClick={() => query.refetch()}>
              {t("tryAgain")}
            </button>
          </div>
        )}

        {/* TOURNAMENT LIST */}

        {query.isSuccess && (
          <section className="brackets-grid">
            {tournaments.map((event) => (
              <Link
                key={event.id}
                to={routes.tournamentHref(event.id)}
                className="brackets-tournament-card"
              >
                <TournamentCover id={event.id} name={event.name} startsAt={event.starts_at} viewerKey={`${viewerId ?? "guest"}:${viewerRole ?? "public"}`} />

                <div className="brackets-card-content">
                  <ul className="brackets-status-list">
                    {listTournamentStatuses(event).map((status) => (
                      <li key={status} className={`brackets-status brackets-status-${status}`}>
                        {t(status)}
                      </li>
                    ))}
                  </ul>

                  <h2>{tournamentDisplayName(event.name, event.starts_at)}</h2>

                  <p>{formatDate(event.starts_at)}</p>

                  {event.location && (
                    <p>{event.location}</p>
                  )}

                  <div className="brackets-card-footer">
                    <span>
                      {t("viewTournament")}
                    </span>
                    <span aria-hidden="true">→</span>
                  </div>
                </div>
              </Link>
            ))}

            {tournaments.length === 0 && (
              <div className="brackets-empty">
                <h3>
                  {t("noTournamentsFound")}
                </h3>
                <p>
                  {t("checkBackOrChangeSearch")}
                </p>
              </div>
            )}
          </section>
        )}

      </div>
      <EsgriminhoRain />
    </main>
  );
}
