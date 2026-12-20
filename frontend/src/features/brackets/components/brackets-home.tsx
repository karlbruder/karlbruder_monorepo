import { useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useLanguage } from "@/hooks/use-language";

import { getTournaments } from "@/features/brackets/api/brackets";
import "@/features/brackets/styles/brackets.css";
import { EsgriminhoGame } from "@/features/brackets/components/esgriminho-game";
import { TournamentCover, tournamentDisplayName } from "@/features/brackets/components/tournament-cover";

type TournamentTab = "future" | "past";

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

export function BracketsHome() {
  const { session, authReady } = useAuthSession();
  const { locale } = useLanguage();
  const { t } = useTranslation("competition");

  const [tab, setTab] = useState<TournamentTab>("future");
  const [search, setSearch] = useState("");

  const query = useQuery({
    queryKey: [
      "brackets-tournaments",
      session?.user.id,
      session?.user.app_metadata?.karlbruder_role
    ],
    queryFn: ({ signal }) => getTournaments(signal),
    enabled: authReady,
  });

  const localDay = (value: Date) =>
    value.toLocaleDateString("sv-SE", {
      timeZone: "America/Sao_Paulo",
    });

  const today = localDay(new Date());

  const tournaments = (query.data ?? [])
    .filter((event) => {
      const end = localDay(
        new Date(event.ends_at ?? event.starts_at)
      );

      const past = end < today;

      return tab === "past" ? past : !past;
    })
    .filter((event) =>
      tournamentDisplayName(event.name, event.starts_at).toLowerCase().includes(
        search.trim().toLowerCase()
      )
    )
    .sort((a, b) => {
      const difference =
        new Date(a.starts_at).getTime() -
        new Date(b.starts_at).getTime();

      return tab === "future"
        ? difference
        : -difference;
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

        {/* HEADER */}

        <header className="brackets-header">
          <div>
            <h1>{t("brackets")}</h1>

            <p>
              {t("tournamentsAndResults")}
            </p>
          </div>

        </header>

        {/* TABS */}

        <nav
          className="brackets-tabs"
          aria-label={t("tournamentPeriod")}
        >
          <button
            type="button"
            aria-pressed={tab === "future"}
            className={tab === "future" ? "active" : ""}
            onClick={() => setTab("future")}
          >
            {t("upcomingTournaments")}
          </button>

          <button
            type="button"
            aria-pressed={tab === "past"}
            className={tab === "past" ? "active" : ""}
            onClick={() => setTab("past")}
          >
            {t("pastTournaments")}
          </button>
        </nav>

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
                to={`/tournaments/${event.id}`}
                className="brackets-tournament-card"
              >
                <TournamentCover id={event.id} name={event.name} startsAt={event.starts_at} viewerKey={`${session?.user.id ?? "guest"}:${session?.user.app_metadata?.karlbruder_role ?? "public"}`} />

                <div className="brackets-card-content">
                  <span className="brackets-status">
                    {tab === "past"
                      ? t("pastEvent")
                      : localDay(new Date(event.starts_at)) <= today
                        ? t("inProgress")
                        : t("upcoming")}
                  </span>

                  <h2>{tournamentDisplayName(event.name, event.starts_at)}</h2>

                  <p>{formatDate(event.starts_at)}</p>

                  {event.location && (
                    <p>{event.location}</p>
                  )}

                  {event.discipline && (
                    <p>{event.discipline}</p>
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
