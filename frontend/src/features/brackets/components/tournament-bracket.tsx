import { type ReactNode } from "react";
import { bracketErrorKey } from "@/features/brackets/utils/bracket-errors";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { Overview, Phase } from "@/features/brackets/api/schemas";
import { BracketHero } from "@/features/brackets/components/bracket-hero";
import { DisciplinePicker } from "@/features/brackets/components/discipline-picker";
import { BracketRanking } from "@/features/brackets/components/bracket-ranking";
import { MatchCard, RoundCard } from "@/features/brackets/components/match-card";
import { TournamentMatch } from "@/features/brackets/components/tournament-match";
import { TournamentOverview } from "@/features/brackets/components/tournament-overview";
import { RoundArenaMatches } from "@/features/brackets/components/round-arena-matches";
import { bracketAreas, disciplineLabels, type Selection, type Tab } from "@/features/brackets/utils/bracket-view";
import { useBracket, useBracketOverview } from "@/features/brackets/hooks/use-bracket";
import { penaltiesForRounds } from "@/features/brackets/utils/penalty-effects";
import "@/features/brackets/styles/tournament-bracket.css";
import "@/features/brackets/styles/match-athlete.css";
import { routes } from "@/routes";

function BracketPanel({
  id,
  discipline,
  viewerKey,
  tab,
}: {
  id: number;
  discipline: string;
  viewerKey: string;
  tab: Tab;
}) {
  const { t: tr } = useTranslation("bracket");
  const { t: tErrors } = useTranslation("bracketErrors");
  const [params, setParams] = useSearchParams();
  const roundValue = Number(params.get("round"));
  const round = Number.isSafeInteger(roundValue) && roundValue > 0 ? roundValue : null;
  const setRound = (value: number | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete("round");
    else next.set("round", String(value));
    setParams(next);
  };
  const navigate = useNavigate();
  const openMatch = (selection: Selection) => {
    navigate(routes.tournamentMatchHref(id, selection.match), { state: { bracketPath: routes.tournamentHref(id) } });
  };
  const query = useBracket(id, discipline, viewerKey);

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
      {tab === "results" ? (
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
  account,
  viewerKey,
  renderCover,
  registrationNumber,
  registrationStatus,
  registrationUnknown,
  competitionOpen = true,
  canManage = false,
}: {
  id: number;
  account?: string;
  viewerKey: string;
  competitionOpen?: boolean;
  canManage?: boolean;
  registrationNumber?: string;
  registrationStatus?: ReactNode;
  registrationUnknown?: boolean;
  renderCover?: (tournament: Overview) => ReactNode;
}) {
  const { t: tr } = useTranslation("bracket");
  const [params, setParams] = useSearchParams();
  const overview = useBracketOverview(id, viewerKey);
  const requested = params.get("view");
  const tab = competitionOpen ? bracketAreas.find(area => area.id === requested && area.id !== "manage")?.id : undefined;
  const choose = (view?: Tab, discipline?: string) => {
    const next = new URLSearchParams(params);
    if (view !== tab || discipline !== params.get("discipline")) next.delete("round");
    if (view) next.set("view", view);
    else next.delete("view");
    if (discipline) next.set("discipline", discipline);
    setParams(next);
  };

  if (overview.isLoading) return <main className="bc-page"><p role="status">{tr("loadingTournament")}</p></main>;
  if (!overview.data || overview.isError) return <main className="bc-page"><p role="alert">{tr("tournamentUnavailable")}</p><Link to={routes.tournaments}>{tr("back")}</Link></main>;

  const tournament = overview.data;
  const selected = params.get("discipline");
  const current = tournament.disciplines.find(discipline => discipline.discipline === selected)?.discipline ?? tournament.disciplines[0]?.discipline;
  return (
    <main className="bc-page">
      <BracketHero tournament={tournament} eyebrow={tr("tournament")} compact={!!tab} currentLabel={tab ? tr(bracketAreas.find(area => area.id === tab)?.title ?? "") : undefined}>
        {!tab && <div className="bc-hero-tags">{tournament.disciplines.map(discipline => <span key={discipline.discipline}>{(disciplineLabels[discipline.discipline] ? tr(disciplineLabels[discipline.discipline]) : discipline.discipline)}</span>)}</div>}
      </BracketHero>
      {!tab ? (
        <TournamentOverview
          t={tournament}
          account={account}
          viewerKey={viewerKey}
          competitionOpen={competitionOpen}
          canManage={canManage}
          registrationNumber={registrationNumber}
          registrationStatus={registrationStatus}
          registrationUnknown={registrationUnknown}
          discipline={current}
          renderCover={renderCover}
        />
      ) : (
        <>
          <div className="bc-row bc-section-heading">
            <div className="bc-heading-group">
              <span className="bc-kicker">{tr("bracketTitle")}</span>
              <h2>{tr(bracketAreas.find(area => area.id === tab)?.title ?? "")}</h2>
            </div>
            <button type="button" onClick={() => choose(undefined, current)}>{tr("tournamentOverview")}</button>
          </div>
          {!current ? (
            <section className="bc-panel">
              <p>{tr("disciplinesHaveNotBeenConfiguredYet")}</p>
            </section>
          ) : (
            <>
              <DisciplinePicker disciplines={tournament.disciplines} current={current} onChange={discipline => choose(tab, discipline)} />
              <BracketPanel key={`${id}-${current}-${tab}-${viewerKey}`} id={id} discipline={current} viewerKey={viewerKey} tab={tab} />
            </>
          )}
        </>
      )}
    </main>
  );
}

export function TournamentBracket(props: { id: number; account?: string; viewerKey: string; competitionOpen?: boolean; canManage?: boolean; matchId?: number; registrationNumber?: string; registrationStatus?: ReactNode; registrationUnknown?: boolean; renderCover?: (tournament: Overview) => ReactNode }) {
  if (props.matchId === undefined) return <TournamentBracketOverview {...props} />;
  return <main className="bc-page bc-match-screen">
    <TournamentMatch id={props.id} matchId={props.matchId} viewerKey={props.viewerKey} />
  </main>;
}
