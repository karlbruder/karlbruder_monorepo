import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useLanguage } from "@/hooks/use-language";

import { getTournaments } from "../api/brackets";
import "../styles/brackets.css";

type TournamentTab = "future" | "past";

export function BracketsHome() {
  const { session, authReady } = useAuthSession();
  const { language } = useLanguage();

  const en = language === "en";

  const admin =
    authReady &&
    session?.user.app_metadata?.karlbruder_role === "admin";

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
      event.name.toLowerCase().includes(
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
      en ? "en-US" : "pt-BR",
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
            <h1>Chaves de Torneios</h1>

            <p>
              {en
                ? "Tournaments and results"
                : "Torneios e resultados"}
            </p>
          </div>

          {admin && (
            <div className="brackets-admin-actions">

              <Link
                to="/staff/tournaments"
                className="brackets-button secondary"
              >
                {en ? "Manage" : "Gerenciar"}
              </Link>

              <Link
                to="/staff/tournaments/new"
                className="brackets-button primary"
              >
                + {en
                  ? "Create tournament"
                  : "Criar torneio"}
              </Link>

            </div>
          )}
        </header>

        {/* TABS */}

        <nav
          className="brackets-tabs"
          aria-label={en ? "Tournament period" : "Período dos torneios"}
        >
          <button
            type="button"
            aria-pressed={tab === "future"}
            className={tab === "future" ? "active" : ""}
            onClick={() => setTab("future")}
          >
            {en ? "Upcoming tournaments" : "Torneios futuros"}
          </button>

          <button
            type="button"
            aria-pressed={tab === "past"}
            className={tab === "past" ? "active" : ""}
            onClick={() => setTab("past")}
          >
            {en ? "Past tournaments" : "Torneios passados"}
          </button>
        </nav>

        {/* SEARCH */}

        <input
          type="search"
          className="brackets-search"
          aria-label={en ? "Search tournaments" : "Buscar torneio"}
          placeholder={
            en ? "Search tournaments..." : "Buscar torneio..."
          }
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        {/* LOADING AND ERROR */}

        {(!authReady || query.isLoading) && (
          <p role="status">
            {en ? "Loading tournaments..." : "Carregando torneios..."}
          </p>
        )}

        {query.isError && (
          <div role="alert" className="brackets-empty">
            <p>
              {en
                ? "Could not load tournaments."
                : "Não foi possível carregar os torneios."}
            </p>
            <button onClick={() => query.refetch()}>
              {en ? "Try again" : "Tentar novamente"}
            </button>
          </div>
        )}

        {/* TOURNAMENT LIST */}

        {query.isSuccess && (
          <section className="brackets-grid">
            {tournaments.map((event) => (
              <Link
                key={event.id}
                to={`/chaves/${event.id}`}
                className="brackets-tournament-card"
              >
                <div className="brackets-card-banner">
                  <span>
                    {new Date(event.starts_at).getFullYear()}
                  </span>
                </div>

                <div className="brackets-card-content">
                  <span className="brackets-status">
                    {tab === "past"
                      ? en ? "Past event" : "Evento passado"
                      : localDay(new Date(event.starts_at)) <= today
                        ? en ? "In progress" : "Em andamento"
                        : en ? "Upcoming" : "Em breve"}
                  </span>

                  <h2>{event.name}</h2>

                  <p>{formatDate(event.starts_at)}</p>

                  {event.location && (
                    <p>{event.location}</p>
                  )}

                  {event.discipline && (
                    <p>{event.discipline}</p>
                  )}

                  <div className="brackets-card-footer">
                    <span>
                      {en ? "View tournament" : "Ver torneio"}
                    </span>
                    <span aria-hidden="true">→</span>
                  </div>
                </div>
              </Link>
            ))}

            {tournaments.length === 0 && (
              <div className="brackets-empty">
                <h3>
                  {en
                    ? "No tournaments found"
                    : "Nenhum torneio encontrado"}
                </h3>
                <p>
                  {en
                    ? "Check back later or change your search."
                    : "Volte mais tarde ou altere sua busca."}
                </p>
              </div>
            )}
          </section>
        )}

      </div>
      <img
      src="/images/esgriminho_dancing.gif"
      alt=""
      aria-hidden="true"
      className="brackets-mascot"
    />
    </main>
  );
}