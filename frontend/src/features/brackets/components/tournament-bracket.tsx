import { useState, type ReactNode } from "react";
import { bracketErrorKey } from "@/features/brackets/utils/bracket-errors";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { Overview, Phase } from "@/features/brackets/api/schemas";
import { tournamentDisplayName } from "@/utils/tournament-display-name";
import { BracketManage } from "@/features/brackets/components/bracket-manage";
import { BracketRanking } from "@/features/brackets/components/bracket-ranking";
import { MatchCard, RoundCard } from "@/features/brackets/components/match-card";
import { TournamentMatch } from "@/features/brackets/components/tournament-match";
import { TournamentOverview } from "@/features/brackets/components/tournament-overview";
import { RoundArenaMatches } from "@/features/brackets/components/round-arena-matches";
import { bracketAreas, disciplineLabels, type Selection, type Tab } from "@/features/brackets/utils/bracket-view";
import {
  useBracket,
  useBracketActions,
  useBracketOverview,
  usePenaltyActions,
} from "@/features/brackets/hooks/use-bracket";
import { penaltiesForRounds } from "@/features/brackets/utils/penalty-effects";
import "@/features/brackets/styles/tournament-bracket.css";
import "@/features/brackets/styles/match-athlete.css";
import { routes } from "@/routes";

function BracketPanel({
  id,
  discipline,
  admin,
  viewerKey,
  tab,
}: {
  id: number;
  discipline: string;
  admin?: string;
  viewerKey: string;
  tab: Tab;
}) {
  const { t: tr } = useTranslation("bracket");
  const { t: tErrors } = useTranslation("bracketErrors");
  const [round, setRound] = useState<number | null>(null);
  const navigate = useNavigate();
  const bracketPath = admin ? routes.staffTournamentBracketHref(id) : routes.tournamentHref(id);
  const openMatch = (selection: Selection) => {
    const path = admin ? routes.staffTournamentMatchHref(id, selection.match) : routes.tournamentMatchHref(id, selection.match);
    navigate(path, { state: { bracketPath } });
  };
  const query = useBracket(id, discipline, viewerKey, admin);
  const mutation = useBracketActions(id, discipline, viewerKey, admin);
  const penaltyMutation = usePenaltyActions(id, discipline, viewerKey, admin);

  if (query.isLoading) return <p role="status">{tr("loadingBracket")}</p>;
  if (query.isError || !query.data) {
    return (
      <div role="alert" className="bc-panel">
        <p>{tErrors(bracketErrorKey(query.error))}</p>
        <button onClick={() => void query.refetch()}>{tr("tryAgain")}</button>
      </div>
    );
  }

  const data = query.data;
  const { state } = data;
  const names = Object.fromEntries(state.participants.map(participant => [participant.id, participant.name]));
  const clubs = Object.fromEntries(state.participants.map(participant => [participant.id, participant.club]));
  const phase: Phase = tab === "finals" ? "finals" : "qualification";
  const tiePhase: Phase = phase === "qualification" ? "qualification_ties" : "final_ties";
  const tagTies = state.tag_ties ?? [];
  const penalties = state.penalties ?? [];
  const selected = state[phase].find(item => item.number === round);
  const rows = phase === "qualification" ? data.standings : data.final_standings;
  const filtered = selected ? (data.round_standings[`${phase}-${selected.number}`] ?? []) : rows;
  // The final starts at zero, so each table only counts the cards of what it ranks.
  const tablePenalties = penaltiesForRounds(
    penalties,
    selected ? [selected] : state[phase],
    selected ? undefined : state.phase_ids?.[phase],
  );


  return (
    <>
      {(mutation.isError || penaltyMutation.isError) && <p role="alert" className="bc-error">{tErrors(bracketErrorKey(mutation.error ?? penaltyMutation.error))}</p>}
      {tab === "manage" && admin ? (
        <BracketManage
          key={`${id}-${discipline}-${admin}`}
          id={id}
          admin={admin}
          data={data}
          actions={mutation.actions}
          busy={mutation.isPending}
          openMatch={openMatch}
          penaltyActions={penaltyMutation.actions}
          penaltyBusy={penaltyMutation.isPending}
        />
      ) : tab === "results" ? (
        <section className="bc-panel bc-results">
          <div className="bc-heading-group">
            <span className="bc-kicker">{tr("podiumOfficialResults")}</span>
            <h2>{tr("finalStandings")}</h2>
          </div>
          {state.completed ? (
            <>
              <div className="bc-podium">
                {[1, 0, 2].map(index => {
                  const standing = data.final_standings[index];
                  return standing ? (
                    <div key={standing.id} className={`bc-place place-${index + 1}`}>
                      <span className="bc-podium-medal" aria-hidden="true">{index + 1 === 1 ? "♛" : index + 1 === 2 ? "Ⅱ" : "Ⅲ"}</span>
                      <span className="bc-place-label">{tr("placeLabel", { place: index + 1 })}</span>
                      <strong>{standing.name}</strong>
                      <small className="bc-podium-club">{standing.club}</small>
                    </div>
                  ) : null;
                })}
              </div>
              <BracketRanking rows={data.final_standings} title={tr("officialResults")} penalties={penalties} />
            </>
          ) : <p className="bc-empty">{tr("podiumUnavailableNotice")}</p>}
        </section>
      ) : (
        <div className="bc-columns">
          <BracketRanking
            rows={filtered}
            title={selected ? tr("roundAthletes", { number: selected.number }) : phase === "qualification" ? tr("overallStandings") : tr("finalPhaseStandings")}
            penalties={tablePenalties}
          />
          <section className="bc-panel bc-confrontations">
            <div className="bc-row">
              <h2>{selected ? `${tr("round")} ${selected.number}` : phase === "qualification" ? tr("qualificationRounds") : tr("finalMatches")}</h2>
              {selected && <button onClick={() => setRound(null)}>{tr("backToRounds")}</button>}
            </div>
            {selected ? (
              <>
                <p className="bc-muted">{tr("statisticsForThisRound")}</p>
                {selected.bye && <p>{tr("bye")}: {names[selected.bye]}</p>}
                <RoundArenaMatches
                  key={`${phase}-${selected.number}`}
                  round={selected}
                  staff={!!admin}
                  renderMatch={match => <MatchCard key={match.id} match={match} names={names} clubs={clubs} penalties={penalties} onClick={() => openMatch({ phase, round: selected.number, match: match.id })} />}
                />
              </>
            ) : phase === "finals" ? (
              <div className={`bc-final-grid${state.finals.some(item => item.arenas?.length) ? " bc-final-arenas" : ""}`}>
                {state.finals.map(item => (
                  <div key={item.number} className="bc-final-round">
                    <RoundCard round={item} onClick={() => setRound(item.number)} />
                    <RoundArenaMatches
                      round={item}
                      staff={!!admin}
                      renderMatch={match => <MatchCard key={match.id} match={match} names={names} clubs={clubs} penalties={penalties} onClick={() => openMatch({ phase, round: item.number, match: match.id })} />}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="bc-round-grid">
                {state.qualification.map(item => <RoundCard key={item.number} round={item} onClick={() => setRound(item.number)} />)}
              </div>
            )}
            {!!state[tiePhase].length && (
              <>
                <h3>{tr("tieBreakMatches")}</h3>
                {state[tiePhase].map(item => (
                  <div key={item.number}>
                    <p>{tr("extraRound")} {item.number}</p>
                    <RoundArenaMatches
                      round={item}
                      staff={!!admin}
                      renderMatch={match => <MatchCard key={match.id} match={match} names={names} clubs={clubs} penalties={penalties} onClick={() => openMatch({ phase: tiePhase, round: item.number, match: match.id })} />}
                    />
                  </div>
                ))}
              </>
            )}
            {phase === "qualification" && !!tagTies.length && (
              <>
                <h3>{tr("tagTieBreak")}</h3>
                {tagTies.map(item => (
                  <div key={item.number}>
                    <p>{tr("extraRound")} {item.number}</p>
                    <RoundArenaMatches
                      round={item}
                      staff={!!admin}
                      renderMatch={match => <MatchCard key={match.id} match={match} names={names} clubs={clubs} penalties={penalties} onClick={() => openMatch({ phase: "tag_ties", round: item.number, match: match.id })} />}
                    />
                  </div>
                ))}
              </>
            )}
            {phase === "qualification" && data.tag_standings && Object.entries(data.tag_standings).map(([tag, rows]) => (
              <BracketRanking key={tag} rows={rows} title={tr("tagStandings", { tag })} penalties={penaltiesForRounds(penalties, state.qualification, state.phase_ids?.qualification)} />
            ))}
            {!state[phase].length && <p className="bc-empty">{tr("noMatchesAvailableYet")}</p>}
          </section>
        </div>
      )}
    </>
  );
}

function TournamentBracketOverview({
  id,
  admin,
  account,
  viewerKey,
  canManage = false,
  renderCover,
}: {
  id: number;
  admin?: string;
  account?: string;
  viewerKey: string;
  canManage?: boolean;
  renderCover?: (tournament: Overview) => ReactNode;
}) {
  const { t: tr } = useTranslation("bracket");
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const overview = useBracketOverview(id, viewerKey);
  const requested = params.get("view");
  const tab = admin ? "manage" : bracketAreas.find(area => area.id === requested && area.id !== "manage")?.id;
  const Container = admin ? "section" : "main";
  const backPath = admin ? routes.staffTournamentHref(id) : routes.tournaments;
  const choose = (view?: Tab, discipline?: string) => {
    const next = new URLSearchParams(params);
    if (view && !admin) next.set("view", view);
    else next.delete("view");
    if (discipline) next.set("discipline", discipline);
    setParams(next);
  };

  if (overview.isLoading) return <Container className="bc-page"><p role="status">{tr("loadingTournament")}</p></Container>;
  if (!overview.data || overview.isError) return <Container className="bc-page"><p role="alert">{tr("tournamentUnavailable")}</p><Link to={backPath}>{tr("back")}</Link></Container>;

  const tournament = overview.data;
  const selected = params.get("discipline");
  const current = tournament.disciplines.find(discipline => discipline.discipline === selected)?.discipline ?? tournament.disciplines[0]?.discipline;
  return (
    <Container className={`bc-page${admin ? " bc-staff-page" : ""}`}>
      <Link className="bc-back-link" to={backPath}>
        ← {admin ? tr("manageTournament") : tr("backToTournaments")}
      </Link>
      <header className={`bc-hero ${tab ? "bc-hero-compact" : ""}`}>
        <div className="bc-hero-copy">
          <small>KARLBRÜDER / {admin ? tr("administration") : tr("tournament")}</small>
          <h1>{tournamentDisplayName(tournament.name, tournament.starts_at)}</h1>
          {tournament.location && <p>{tournament.location}</p>}
          {!tab && <div className="bc-hero-tags">{tournament.disciplines.map(discipline => <span key={discipline.discipline}>{(disciplineLabels[discipline.discipline] ? tr(disciplineLabels[discipline.discipline]) : discipline.discipline)}</span>)}</div>}
        </div>
        <div className="bc-hero-emblem" aria-hidden="true">⚔</div>
      </header>
      {!tab ? (
        <TournamentOverview
          t={tournament}
          account={account}
          viewerKey={viewerKey}
          canManage={canManage}
          renderCover={renderCover}
          onOpen={view => {
            if (view === "manage") {
              if (!canManage) return;
              const search = new URLSearchParams();
              if (current) search.set("discipline", current);
              navigate({
                pathname: routes.staffTournamentBracketHref(id),
                search: search.toString(),
              });
              return;
            }
            choose(view, current);
          }}
        />
      ) : (
        <>
          <div className="bc-row bc-section-heading">
            <div className="bc-heading-group">
              <span className="bc-kicker">{tr("bracketTitle")}</span>
              <h2>{admin ? tr("manageMatches") : tr(bracketAreas.find(area => area.id === tab)?.title ?? "")}</h2>
            </div>
            {admin ? <Link to={routes.tournamentHref(id)}>{tr("viewPublicPage")}</Link> : <button type="button" onClick={() => choose(undefined, current)}>{tr("tournamentOverview")}</button>}
          </div>
          {!current ? (
            <section className="bc-panel">
              <p>{tr("disciplinesHaveNotBeenConfiguredYet")}</p>
              {admin && <Link to={backPath}>{tr("configureTournament")}</Link>}
            </section>
          ) : (
            <>
              <div className="bc-discipline">
                <label>
                  <span>{tr("discipline")}</span>
                  <select value={current} onChange={event => choose(tab, event.target.value)}>
                    {tournament.disciplines.map(discipline => <option value={discipline.discipline} key={discipline.discipline}>{(disciplineLabels[discipline.discipline] ? tr(disciplineLabels[discipline.discipline]) : discipline.discipline)}</option>)}
                  </select>
                </label>
                {admin && <span className="bc-chip">{tr("administratorMode")}</span>}
              </div>
              <BracketPanel key={`${id}-${current}-${tab}-${viewerKey}`} id={id} discipline={current} admin={admin} viewerKey={viewerKey} tab={tab} />
            </>
          )}
        </>
      )}
    </Container>
  );
}

export function TournamentBracket(props: { id: number; admin?: string; account?: string; viewerKey: string; canManage?: boolean; matchId?: number; renderCover?: (tournament: Overview) => ReactNode }) {
  if (props.matchId === undefined) return <TournamentBracketOverview {...props} />;
  const Container = props.admin ? "section" : "main";
  return <Container className={`bc-page${props.admin ? " bc-staff-page" : ""} bc-match-screen`}>
    <TournamentMatch id={props.id} matchId={props.matchId} admin={props.admin} viewerKey={props.viewerKey} />
  </Container>;
}
