import { captureSessionScope } from "@/lib/session-scope";
import { useEffect, useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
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
import { StaffTournamentForm } from "@/features/tournament/components/staff-tournament-form";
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
  const { language } = useLanguage();
  const [offset, setOffset] = useState(0);

  const query = useStaffTournaments(session!.user.id, offset);
  const en = language === "en";
  const total = query.data?.total;

  const dateFormat = new Intl.DateTimeFormat(en ? "en-US" : "pt-BR", {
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
            {en ? "Competition management" : "Gestão de competições"}
          </p>

          <h1>{en ? "Tournaments" : "Torneios"}</h1>

          <p>
            {en
              ? "Create events, organize registrations and manage competitions."
              : "Crie eventos, organize inscrições e gerencie suas competições."}
          </p>
        </div>

        <Link
          className="st-create"
          to="/staff/tournaments/create-competition"
        >
          <StaffListIcon name="plus" />
          {en ? "Create tournament" : "Criar torneio"}
        </Link>
      </header>

      <div className="st-list-heading">
        <div>
          <p className="st-section-kicker">
            {en ? "Administration" : "Administração"}
          </p>
          <h2>{en ? "Your tournaments" : "Torneios cadastrados"}</h2>
        </div>

        {total !== undefined && (
          <span className="st-count">
            {total}{" "}
            {total === 1
              ? (en ? "tournament" : "torneio")
              : (en ? "tournaments" : "torneios")}
          </span>
        )}
      </div>

      {query.isLoading && (
        <div className="st-state" role="status">
          {en ? "Loading tournaments..." : "Carregando torneios..."}
        </div>
      )}

      {query.isError && (
        <div className="st-state st-error" role="alert">
          <p>
            {en
              ? "Could not load tournaments."
              : "Não foi possível carregar os torneios."}
          </p>
          <button type="button" onClick={() => void query.refetch()}>
            {en ? "Try again" : "Tentar novamente"}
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
                              ? (en ? "Registration closed" : "Inscrições fechadas")
                              : (en ? "Registration enabled" : "Inscrições habilitadas")}
                          </span>

                          {event.is_internal && (
                            <span className="st-internal">
                              {en ? "Internal" : "Interno"}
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
                            {en ? "Manage tournament" : "Gerenciar torneio"}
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
              <p>{en ? "No tournaments found." : "Nenhum torneio encontrado."}</p>
              <p>
                {en
                  ? "Use the button above to create your first tournament."
                  : "Use o botão acima para criar seu primeiro torneio."}
              </p>
            </div>
          )}

          {(query.data.total > 20 || offset > 0) && (
            <div className="st-pagination">
              <span>
                {en ? "Page" : "Página"} {Math.floor(offset / 20) + 1}{" "}
                {en ? "of" : "de"} {Math.max(1, Math.ceil(query.data.total / 20))}
              </span>

              <div>
                <button
                  type="button"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - 20))}
                >
                  ← {en ? "Previous" : "Anterior"}
                </button>
                <button
                  type="button"
                  disabled={offset + 20 >= query.data.total}
                  onClick={() => setOffset(offset + 20)}
                >
                  {en ? "Next" : "Próxima"} →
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
  const { language } = useLanguage();
  const navigate = useNavigate();
  const client = useQueryClient();
  const isActiveVisit = useActiveVisit();
  const en = language === "en";

  return (
    <section>
      <h1>{en ? "Create tournament" : "Criar torneio"}</h1>

      <StaffTournamentForm
        userId={session!.user.id}
        language={language}
        onSaved={(saved) => {
          void client.invalidateQueries({ queryKey: ["staff-tournaments"] });
          if (isActiveVisit()) navigate(`/staff/tournaments/${saved.id}`);
        }}
      />

      <section className="review-card staff-tournament-documents">
        <h2>{en ? "Tournament documents" : "Documentos do torneio"}</h2>
        <p>
          {en
            ? "Save the tournament to upload its documents."
            : "Salve o torneio para enviar os documentos."}
        </p>
      </section>
    </section>
  );
}

export function StaffTournamentDetailRoute() {
  const { tournamentId = "" } = useParams();
  const { session } = useAuthSession();
  const { language } = useLanguage();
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
  const en = language === "en";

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
          ? (en
              ? "This tournament has registrations and cannot be deleted."
              : "Este torneio possui inscrições e não pode ser excluído.")
          : (en
              ? "Could not delete the tournament. Try again."
              : "Não foi possível excluir o torneio. Tente novamente.")
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section>
      <Link to="/staff/tournaments">← {en ? "Tournaments" : "Torneios"}</Link>

      {query.isLoading && (
        <p role="status">
          {en ? "Loading tournament..." : "Carregando torneio..."}
        </p>
      )}

      {query.isError && (
        <p role="alert">
          {en
            ? "Could not load this tournament."
            : "Não foi possível carregar este torneio."}{" "}
          <button onClick={() => query.refetch()}>
            {en ? "Try again" : "Tentar novamente"}
          </button>
        </p>
      )}

      {query.data && !missing && (
        <>
          <h1>{en ? "Manage tournament" : "Gerenciar torneio"}</h1>
          <p>{query.data.name}</p>

          <p>
            <Link
              className="st-manage-matches"
              to={`/staff/tournaments/${tournamentId}/competition`}
            >
              <span className="st-manage-matches-icon">
                <StaffListIcon name="swords" />
              </span>

              <span>{en ? "Manage matches" : "Gerenciar confrontos"}</span>

              <StaffListIcon name="arrow" />
            </Link>
          </p>

          <p className="st-operations-links">
            <Link to={`/staff/tournaments/${tournamentId}/athletes`}>
              {en ? "Manage athletes" : "Gerenciar atletas"}
            </Link>
            {" · "}
            <Link to={`/staff/tournaments/${tournamentId}/messaging`}>
              {en ? "Messaging" : "Comunicação"}
            </Link>
            {" · "}
            <Link to={`/staff/tournaments/${tournamentId}/waitlist`}>
              {en ? "Waitlist" : "Lista de espera"}
            </Link>
            {" · "}
            <Link to="/staff/payment-reviews">
              {en ? "Payment review" : "Conferência de pagamentos"}
            </Link>
          </p>

          <StaffTournamentForm
            key={query.data.id}
            userId={session!.user.id}
            event={query.data}
            language={language}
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
            language={language}
            fileName={typeof query.data.cover_file_name === "string" ? query.data.cover_file_name : null}
          />

          <StaffTournamentDocuments
            key={`policies-${query.data.id}`}
            userId={session!.user.id}
            tournamentId={query.data.id}
            language={language}
          />


          <TournamentProducts
            userId={session!.user.id}
            tournamentId={tournamentId}
            language={language}
          />
          <StaffTagConfiguration
            userId={session!.user.id}
            tournamentId={tournamentId}
            language={language}
          />


          <div className="review-card staff-delete-panel">
            {!confirming ? (
              <button
                className="staff-danger-button"
                onClick={() => setConfirming(true)}
              >
                {en ? "Delete tournament" : "Excluir torneio"}
              </button>
            ) : (
              <div>
                <p>
                  {en
                    ? "Delete this tournament? This cannot be undone."
                    : "Excluir este torneio? Esta ação não pode ser desfeita."}
                </p>
                <button
                  className="staff-danger-button"
                  disabled={deleting}
                  onClick={remove}
                >
                  {en ? "Confirm deletion" : "Confirmar exclusão"}
                </button>
                {" "}
                <button
                  disabled={deleting}
                  onClick={() => setConfirming(false)}
                >
                  {en ? "Cancel" : "Cancelar"}
                </button>
              </div>
            )}
          </div>

          {error && <p role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}
