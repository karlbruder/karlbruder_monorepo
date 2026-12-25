import { useState } from "react";
import { competitionErrorKey } from "@/features/brackets/utils/competition-errors";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { type Phase } from "@/features/brackets/api/competition";
import { tournamentDisplayName } from "@/features/brackets/utils/tournament-display-name";
import { CompetitionManage } from "@/features/brackets/components/competition-manage";
import { CompetitionRanking } from "@/features/brackets/components/competition-ranking";
import { MatchCard, RoundCard } from "@/features/brackets/components/match-card";
import { MatchDetail } from "@/features/brackets/components/match-detail";
import { TournamentOverview } from "@/features/brackets/components/tournament-overview";
import { RoundArenaMatches } from "@/features/brackets/components/round-arena-matches";
import { competitionAreas, disciplineLabels, type Selection, type Tab } from "@/features/brackets/utils/competition-view";
import {
  useCompetition,
  useCompetitionMutation,
  useCompetitionOverview,
  usePenaltyMutation,
} from "@/features/brackets/hooks/use-competition";
import { penaltiesForRounds } from "@/features/brackets/utils/penalty-effects";
import "@/features/brackets/styles/bracket-competition.css";
import "@/features/brackets/styles/match-athlete.css";
import { routes } from "@/routes";

function CompetitionPanel({
  id,
  discipline,
  admin,
  viewerKey,
  tab,
  matchId,
}: {
  id: number;
  discipline: string;
  admin?: string;
  viewerKey: string;
  tab: Tab;
  matchId?: number;
}) {
  const { t: tr } = useTranslation("competition");
  const { t: tErrors } = useTranslation("competitionErrors");
  const [round, setRound] = useState<number | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const competitionPath = admin ? routes.staffTournamentCompetitionHref(id) : routes.tournamentHref(id);
  const back = () => {
    if (location.state?.competitionPath === competitionPath) navigate(-1);
    else navigate(`${competitionPath}?${params}`);
  };
  const openMatch = (selection: Selection) => {
    const path = admin ? routes.staffTournamentMatchHref(id, selection.match) : routes.tournamentMatchHref(id, selection.match);
    const search = new URLSearchParams(params);
    search.set("discipline", discipline);
    navigate(`${path}?${search}`, { state: { competitionPath } });
  };
  const query = useCompetition(id, discipline, viewerKey, admin);
  const mutation = useCompetitionMutation(id, discipline, viewerKey, admin);
  const penaltyMutation = usePenaltyMutation(id, discipline, viewerKey, admin);

  if (query.isLoading) return <p role="status">{tr("loadingCompetition")}</p>;
  if (query.isError || !query.data) {
    return (
      <div role="alert" className="bc-panel">
        <p>{tErrors(competitionErrorKey(query.error))}</p>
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
  const roundsFor = (kind: Phase) => kind === "tag_ties" ? tagTies : state[kind];
  const selected = state[phase].find(item => item.number === round);
  const detailPhase = (["qualification", "finals", "qualification_ties", "final_ties", "tag_ties"] as Phase[])
    .find(kind => roundsFor(kind).some(item => item.matches.some(match => match.id === matchId)));
  const detailRound = detailPhase ? roundsFor(detailPhase).find(item => item.matches.some(match => match.id === matchId)) : undefined;
  const detailMatch = detailRound?.matches.find(match => match.id === matchId);
  const rows = phase === "qualification" ? data.standings : data.final_standings;
  const filtered = selected ? (data.round_standings[`${phase}-${selected.number}`] ?? []) : rows;
  // The final starts at zero, so each table only counts the cards of what it ranks.
  const tablePenalties = penaltiesForRounds(
    penalties,
    selected ? [selected] : state[phase],
    selected ? undefined : state.phase_ids?.[phase],
  );

  if (matchId !== undefined) {
    if (!detailRound || !detailMatch || !detailPhase) return <section className="bc-panel"><p role="alert">{tr("matchUnavailable")}</p><button onClick={back}>{tr("backToCompetition")}</button></section>;
    return (
        <MatchDetail
          key={matchId}
          m={detailMatch}
          round={detailRound}
          phase={detailPhase}
          names={names}
          clubs={clubs}
          admin={tab === "manage" && !!admin}
          act={mutation.mutateAsync}
          busy={mutation.isPending}
          close={back}
          points={detailRound.points ?? state.points}
          timeLimit={detailRound.match_time_limit_seconds ?? data.disciplines.find(item => item.discipline === discipline)?.match_time_limit_seconds ?? 180}
          penalties={penalties}
          mutatePenalty={tab === "manage" && admin ? penaltyMutation.mutateAsync : undefined}
          penaltyBusy={penaltyMutation.isPending}
        />
    );
  }

  return (
    <>
      {(mutation.isError || penaltyMutation.isError) && <p role="alert" className="bc-error">{tErrors(competitionErrorKey(mutation.error ?? penaltyMutation.error))}</p>}
      {tab === "manage" && admin ? (
        <CompetitionManage
          key={`${id}-${discipline}-${admin}`}
          id={id}
          admin={admin}
          data={data}
          act={mutation.mutateAsync}
          busy={mutation.isPending}
          openMatch={openMatch}
          mutatePenalty={penaltyMutation.mutateAsync}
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
              <CompetitionRanking rows={data.final_standings} title={tr("officialResults")} penalties={penalties} />
            </>
          ) : <p className="bc-empty">{tr("podiumUnavailableNotice")}</p>}
        </section>
      ) : (
        <div className="bc-columns">
          <CompetitionRanking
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
              <CompetitionRanking key={tag} rows={rows} title={tr("tagStandings", { tag })} penalties={penaltiesForRounds(penalties, state.qualification, state.phase_ids?.qualification)} />
            ))}
            {!state[phase].length && <p className="bc-empty">{tr("noMatchesAvailableYet")}</p>}
          </section>
        </div>
      )}
    </>
  );
}

export function BracketCompetition({
  id,
  admin,
  account,
  viewerKey,
  canManage = false,
  matchId,
}: {
  id: number;
  admin?: string;
  account?: string;
  viewerKey: string;
  canManage?: boolean;
  matchId?: number;
}) {
  const { t: tr } = useTranslation("competition");
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const overview = useCompetitionOverview(id, viewerKey);
  const requested = params.get("view");
  const tab = admin ? "manage" : competitionAreas.find(area => area.id === requested && area.id !== "manage")?.id ?? (matchId !== undefined ? "qualification" : undefined);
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
    <Container className={`bc-page${admin ? " bc-staff-page" : ""}${matchId !== undefined ? " bc-match-screen" : ""}`}>
      {matchId === undefined && <>
      <Link className="bc-back-link" to={backPath}>
        ← {admin ? tr("manageTournament") : tr("backToTournaments")}
      </Link>
      <header className={`bc-hero ${tab ? "bc-hero-compact" : ""}`}>
        <div className="bc-hero-copy">
          <small>KARLBRÜDER / {admin ? tr("administration") : tr("competition")}</small>
          <h1>{tournamentDisplayName(tournament.name, tournament.starts_at)}</h1>
          {tournament.location && <p>{tournament.location}</p>}
          {!tab && <div className="bc-hero-tags">{tournament.disciplines.map(discipline => <span key={discipline.discipline}>{(disciplineLabels[discipline.discipline] ? tr(disciplineLabels[discipline.discipline]) : discipline.discipline)}</span>)}</div>}
        </div>
        <div className="bc-hero-emblem" aria-hidden="true">⚔</div>
      </header>
      </>}
      {matchId !== undefined ? (
        current ? <CompetitionPanel key={`${id}-${current}-${viewerKey}-${matchId}`} id={id} discipline={current} admin={admin} viewerKey={viewerKey} tab={tab ?? "qualification"} matchId={matchId} /> : <p role="alert">{tr("matchUnavailable")}</p>
      ) : !tab ? (
        <TournamentOverview
          t={tournament}
          account={account}
          viewerKey={viewerKey}
          canManage={canManage}
          onOpen={view => {
            if (view === "manage") {
              if (!canManage) return;
              const search = new URLSearchParams();
              if (current) search.set("discipline", current);
              navigate({
                pathname: routes.staffTournamentCompetitionHref(id),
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
              <span className="bc-kicker">{tr("competitionTitle")}</span>
              <h2>{admin ? tr("manageMatches") : tr(competitionAreas.find(area => area.id === tab)?.title ?? "")}</h2>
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
              <CompetitionPanel key={`${id}-${current}-${tab}-${viewerKey}`} id={id} discipline={current} admin={admin} viewerKey={viewerKey} tab={tab} />
            </>
          )}
        </>
      )}
    </Container>
  );
}
