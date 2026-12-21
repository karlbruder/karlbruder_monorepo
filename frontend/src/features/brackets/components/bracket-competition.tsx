import { useState } from "react";
import { competitionErrorKey } from "@/features/brackets/utils/competition-errors";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getOverview, getCompetition, mutateCompetition, type Competition, type Phase } from "@/features/brackets/api/competition";
import { tournamentDisplayName } from "@/features/brackets/utils/tournament-display-name";
import { CompetitionManage } from "@/features/brackets/components/competition-manage";
import { CompetitionRanking } from "@/features/brackets/components/competition-ranking";
import { MatchCard, RoundCard } from "@/features/brackets/components/match-card";
import { MatchDetail } from "@/features/brackets/components/match-detail";
import { TournamentOverview } from "@/features/brackets/components/tournament-overview";
import { RoundArenaMatches } from "@/features/brackets/components/round-arena-matches";
import { competitionAreas, modalityLabels, type Selection, type Tab } from "@/features/brackets/utils/competition-view";
import "@/features/brackets/styles/bracket-competition.css";
import "@/features/brackets/styles/match-athlete.css";
import { routes } from "@/app/routes";

const PUBLIC_COMPETITION_REFRESH_INTERVAL_MS = 10_000;

function CompetitionPanel({id,modality,admin,viewerKey,tab}:{id:number;modality:string;admin?:string;viewerKey:string;tab:Tab}){
 const { t: tr } = useTranslation("competition");
 const { t: tErrors } = useTranslation("competitionErrors");
 const client=useQueryClient();const [round,setRound]=useState<number|null>(null);const [detail,setDetail]=useState<Selection|null>(null);
 const key=["competition",id,modality,viewerKey,admin?"staff":"public"];
 const query=useQuery({queryKey:key,queryFn:({signal})=>getCompetition(id,modality,signal,admin),refetchInterval:admin?false:PUBLIC_COMPETITION_REFRESH_INTERVAL_MS,refetchOnWindowFocus:!admin});
 const mutation=useMutation({onMutate:async()=>{await client.cancelQueries({queryKey:key,exact:true});},mutationFn:(body:Record<string,unknown>)=>{const current=client.getQueryData<Competition>(key);if(!admin||!current)throw new Error("unauthorizedOrUnavailable");return mutateCompetition(id,modality,admin,{...body,revision:current.revision});},onSuccess:data=>{client.setQueryData(key,data);void client.invalidateQueries({queryKey:["competition",id,modality],predicate:q=>q.queryKey[3]!==viewerKey||q.queryKey[4]!=="staff"});}});
 if(query.isLoading)return <p role="status">{tr("loadingCompetition")}</p>;
 if(query.isError||!query.data)return <div role="alert" className="bc-panel"><p>{tErrors(competitionErrorKey(query.error))}</p><button onClick={()=>void query.refetch()}>{tr("tryAgain")}</button></div>;
 const data=query.data;const {state}=data;const names=Object.fromEntries(state.participants.map(p=>[p.id,p.name]));const clubs=Object.fromEntries(state.participants.map(p=>[p.id,p.club]));const phase:Phase=tab==="finals"?"finals":"qualification";const tiePhase:Phase=phase==="qualification"?"qualification_ties":"final_ties";const selected=state[phase].find(r=>r.number===round);const detailRound=detail?state[detail.phase].find(r=>r.number===detail.round):undefined;const detailMatch=detailRound?.matches.find(m=>m.id===detail?.match);
 // Admin preview uses staff data; guests only receive published rounds.
 const rows=phase==="qualification"?data.standings:data.final_standings;
 const filtered=selected?(data.round_standings[`${phase}-${selected.number}`]??[]):rows;
 return <>{mutation.isError&&!detail&&<p role="alert" className="bc-error">{tErrors(competitionErrorKey(mutation.error))}</p>}{tab==="manage"&&admin?<CompetitionManage key={`${id}-${modality}-${admin}`} id={id} admin={admin} data={data} act={mutation.mutateAsync} busy={mutation.isPending} openMatch={setDetail}/>:tab==="results"?<section className="bc-panel bc-results"><div className="bc-heading-group"><span className="bc-kicker">{tr("podiumOfficialResults")}</span><h2>{tr("finalStandings")}</h2></div>{state.completed?<><div className="bc-podium">{[1,0,2].map(i=>{const r=data.final_standings[i];return r?<div key={r.id} className={`bc-place place-${i+1}`}><span className="bc-podium-medal" aria-hidden="true">{i+1===1?"♛":i+1===2?"Ⅱ":"Ⅲ"}</span><span className="bc-place-label">{tr("placeLabel", { place: i+1 })}</span><strong>{r.name}</strong><small className="bc-podium-club">{r.club}</small></div>:null;})}</div><CompetitionRanking rows={data.final_standings} title={tr("officialResults")}/></>:<p className="bc-empty">{tr("podiumUnavailableNotice")}</p>}</section>:<div className="bc-columns"><CompetitionRanking rows={filtered} title={selected?tr("roundAthletes", { number: selected.number }):phase==="qualification"?tr("overallStandings"):tr("finalPhaseStandings")}/><section className="bc-panel bc-confrontations"><div className="bc-row"><h2>{selected?`${tr("round")} ${selected.number}`:phase==="qualification"?tr("qualificationRounds"):tr("finalMatches")}</h2>{selected&&<button onClick={()=>setRound(null)}>{tr("backToRounds")}</button>}</div>{selected?<><p className="bc-muted">{tr("statisticsForThisRound")}</p>{selected.bye&&<p>{tr("bye")}: {names[selected.bye]}</p>}<RoundArenaMatches key={`${phase}-${selected.number}`} round={selected} staff={!!admin} renderMatch={m=><MatchCard key={m.id} match={m} names={names} clubs={clubs} onClick={()=>setDetail({phase,round:selected.number,match:m.id})}/>}/></>:phase==="finals"?<div className={`bc-final-grid${state.finals.some(r=>r.arenas?.length)?" bc-final-arenas":""}`}>{state.finals.map(r=><div key={r.number} className="bc-final-round"><RoundCard round={r} onClick={()=>setRound(r.number)}/><RoundArenaMatches round={r} staff={!!admin} renderMatch={m=><MatchCard key={m.id} match={m} names={names} clubs={clubs} onClick={()=>setDetail({phase,round:r.number,match:m.id})}/>}/></div>)}</div>:<div className="bc-round-grid">{state.qualification.map(r=><RoundCard key={r.number} round={r} onClick={()=>setRound(r.number)}/>)}</div>}{!!state[tiePhase].length&&<><h3>{tr("tieBreakMatches")}</h3>{state[tiePhase].map(r=><div key={r.number}><p>{tr("extraRound")} {r.number}</p><RoundArenaMatches round={r} staff={!!admin} renderMatch={m=><MatchCard key={m.id} match={m} names={names} clubs={clubs} onClick={()=>setDetail({phase:tiePhase,round:r.number,match:m.id})}/>}/></div>)}</>}{!state[phase].length&&<p className="bc-empty">{tr("noMatchesAvailableYet")}</p>}</section></div>}{detail&&detailRound&&detailMatch&&<MatchDetail key={detail.match} m={detailMatch} round={detailRound} phase={detail.phase} names={names} clubs={clubs} admin={tab==="manage"&&!!admin} act={mutation.mutateAsync} busy={mutation.isPending} close={()=>setDetail(null)} points={detailRound.points ?? state.points} timeLimit={detailRound.match_time_limit_seconds ?? data.modalities.find(item=>item.modality===modality)?.match_time_limit_seconds ?? 180}/>}</>;
}

export function BracketCompetition({
  id,
  admin,
  account,
  viewerKey,
  canManage = false,
}: {
  id: number;
  admin?: string;
  account?: string;
  viewerKey: string;
  canManage?: boolean;
}) {
  const { t: tr } = useTranslation("competition");
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const overview = useQuery({
    queryKey: ["competition-overview", id, viewerKey],
    queryFn: ({signal}) => getOverview(id, signal),
  });
  const requested = params.get("view");
  const tab = admin ? "manage" : competitionAreas.find(a => a.id === requested && a.id !== "manage")?.id;
  const Container = admin ? "section" : "main";
  const backPath = admin ? routes.staffTournamentHref(id) : routes.tournaments;
  const choose = (view?:Tab, modality?:string) => {
    const next = new URLSearchParams(params);
    if (view && !admin) next.set("view", view);
    else next.delete("view");
    if (modality) next.set("modality", modality);
    setParams(next);
  };

  if (overview.isLoading) return <Container className="bc-page"><p role="status">{tr("loadingTournament")}</p></Container>;
  if (!overview.data || overview.isError) return <Container className="bc-page"><p role="alert">{tr("tournamentUnavailable")}</p><Link to={backPath}>{tr("back")}</Link></Container>;

  const t = overview.data;
  const selected = params.get("modality");
  const current = t.modalities.find(m => m.modality === selected)?.modality ?? t.modalities[0]?.modality;
  return (
    <Container className={`bc-page${admin ? " bc-staff-page" : ""}`}>
      <Link className="bc-back-link" to={backPath}>
        ← {admin ? tr("manageTournament") : tr("backToTournaments")}
      </Link>
      <header className={`bc-hero ${tab ? "bc-hero-compact" : ""}`}>
        <div className="bc-hero-copy">
          <small>KARLBRÜDER / {admin ? tr("administration") : tr("competition")}</small>
          <h1>{tournamentDisplayName(t.name,t.starts_at)}</h1>
          {t.location && <p>{t.location}</p>}
          {!tab && <div className="bc-hero-tags">{t.modalities.map(m => <span key={m.modality}>{(modalityLabels[m.modality] ? tr(modalityLabels[m.modality]) : m.modality)}</span>)}</div>}
        </div>
        <div className="bc-hero-emblem" aria-hidden="true">⚔</div>
      </header>
      {!tab ? (
        <TournamentOverview
          t={t}
          account={account}
          viewerKey={viewerKey}
          canManage={canManage}
          onOpen={view => {
            if (view === "manage") {
              if (!canManage) return;
              const search = new URLSearchParams();
              if (current) search.set("modality", current);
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
              <h2>{admin ? tr("manageMatches") : tr(competitionAreas.find(a => a.id === tab)?.title ?? "")}</h2>
            </div>
            {admin ? <Link to={routes.tournamentHref(id)}>{tr("viewPublicPage")}</Link> : <button type="button" onClick={() => choose(undefined,current)}>{tr("tournamentOverview")}</button>}
          </div>
          {!current ? (
            <section className="bc-panel">
              <p>{tr("disciplinesHaveNotBeenConfiguredYet")}</p>
              {admin && <Link to={backPath}>{tr("configureTournament")}</Link>}
            </section>
          ) : (
            <>
              <div className="bc-modality">
                <label><span>{tr("discipline")}</span><select value={current} onChange={e => choose(tab,e.target.value)}>{t.modalities.map(m => <option value={m.modality} key={m.modality}>{(modalityLabels[m.modality] ? tr(modalityLabels[m.modality]) : m.modality)}</option>)}</select></label>
                {admin && <span className="bc-chip">{tr("administratorMode")}</span>}
              </div>
              <CompetitionPanel key={`${id}-${current}-${tab}-${viewerKey}`} id={id} modality={current} admin={admin} viewerKey={viewerKey} tab={tab} />
            </>
          )}
        </>
      )}
    </Container>
  );
}
