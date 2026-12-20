import { useContext, useState } from "react";
import { LanguageContext } from "@/hooks/use-language";
import { competitionErrorMessage } from "@/features/brackets/utils/competition-errors";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient, useQueries } from "@tanstack/react-query";
import { getOverview, getCompetition, mutateCompetition, type Competition, type Standing, type Match, type Round, type Phase, type Assault, type Overview, type TournamentDocument, getPolicyDocuments, getAdditionalDocuments, getDocumentBlob, isPairingAuthorizationRequired } from "@/features/brackets/api/competition";
import { TournamentCover, tournamentDisplayName } from "@/features/brackets/components/tournament-cover";
import { PairingAudit, SwissPairingEditor } from "@/features/brackets/components/swiss-pairing-editor";
import { matchResult } from "@/features/brackets/components/match-result";
import { CompetitorImport } from "@/features/brackets/components/competitor-import";
import { RoundCountSettings } from "@/features/brackets/components/round-count-settings";
import { EditDialog } from "@/components/edit-dialog";
import { ArenaGenerationDialog, RoundArenaMatches } from "@/features/brackets/components/round-arenas";
import "@/features/brackets/styles/bracket-competition.css";
import "@/features/brackets/styles/match-athlete.css";

const PUBLIC_COMPETITION_REFRESH_INTERVAL_MS = 10_000;

const labels:Record<string,string>={longsword:"longsword",sabre:"sabre",rapier:"rapier",rapier_dagger:"rapierAndDagger",singlestick:"singlestick",sword_buckler:"swordAndBuckler",sidesword:"sidesword"};
const kinds:Record<Assault["kind"],string>={limbs:"limbs",torso:"torso",head:"head",control:"controlHit",none:"noScore",inconclusive:"inconclusiveRestart"};
type Tab="rounds"|"finals"|"results"|"manage";
type Selection={phase:Phase;round:number;match:string};
type Act=(body:Record<string,unknown>)=>Promise<unknown>;
const phaseLabel=(p:Phase)=>({rounds:"qualificationLabel",finals:"final",qualification_ties:"qualificationTieBreak",final_ties:"finalTieBreak"}[p]);
const format=(units:number,en:boolean)=>(units/42).toLocaleString(en ? "en-US" : "pt-BR",{maximumFractionDigits:2});

function Ranking({rows,title}:{rows:Standing[];title:string}){
 const { t: tr } = useTranslation("competition");
 const en = useContext(LanguageContext)?.language === "en";
//  const [sort,setSort]=useState(title==="Resultados oficiais"?"ranking":"balance");
 const [sort, setSort] = useState("ranking");
 const ordered=sort==="balance"?[...rows].sort((a,b)=>b.balance-a.balance||b.units-a.units):rows;
 return <section className="bc-panel bc-ranking">
   <div className="bc-row"><div className="bc-heading-group"><span className="bc-kicker">{tr("performance")} · {rows.length} {en ? (rows.length === 1 ? "athlete" : "athletes") : (rows.length === 1 ? "atleta" : "atletas")}</span><h2>{title}</h2></div><label className="bc-inline">{tr("sortBy")} <select value={sort} onChange={e=>setSort(e.target.value)}><option value="ranking">{tr("officialRanking")}</option><option value="balance">{tr("pointDifference")}</option></select></label></div>
   <p className="bc-muted">{tr("rankingPointsExplanation")}</p>
   <div className="bc-table-wrap"><table><thead><tr><th scope="col">#</th><th scope="col">{tr("athleteLabel")}</th><th scope="col" title={tr("pointsScored")}>PF</th><th scope="col" title={tr("pointsAgainst")}>PT</th><th scope="col" title={tr("wins")}>{en ? "W" : "V"}</th><th scope="col" title={tr("losses")}>{en ? "L" : "D"}</th><th scope="col" title={tr("draws")}>{en ? "D" : "E"}</th><th scope="col">{tr("difference")}</th><th scope="col">Ranking</th></tr></thead><tbody>{ordered.map((r,i)=><tr key={r.id}><td><span className="bc-rank-position">{i+1}</span></td><td><strong>{r.name}</strong><small>{r.club}{!r.active?` · ${tr("inactive")}`:""}</small></td><td>{r.for}</td><td>{r.against}</td><td className="bc-stat-win">{r.wins}</td><td className="bc-stat-loss">{r.losses}</td><td>{r.draws}</td><td><span className={`bc-balance ${r.balance>0?"positive":r.balance<0?"negative":"neutral"}`}>{r.balance>0?`+${r.balance}`:r.balance}</span></td><td><b className="bc-rank-units">{format(r.units,en)}</b></td></tr>)}</tbody></table>{!rows.length&&<p className="bc-empty">{tr("noParticipantsPublished")}</p>}</div>
   <small className="bc-muted">{tr("pfPointsScoredPtPointsAgainstWWins")}</small>
 </section>;
}
function schoolLabel(club?: string): string {
  return club?.trim() || "";
}

function AthleteIdentity({ name, club, winner = false }: {
  name?: string;
  club?: string;
  winner?: boolean;
}) {
  const { t: tr } = useTranslation("competition");
  return (
    <b className="bc-athlete-identity">
      {name || tr("athleteLabel")}
      <small className="bc-athlete-school">{(schoolLabel(club) || tr("schoolNotSpecified"))}</small>
      {winner && <em>{tr("winner")}</em>}
    </b>
  );
}

function MatchCard({match,names,clubs,onClick}:{match:Match;names:Record<string,string>;clubs:Record<string,string>;onClick:()=>void}){
 const { t: tr } = useTranslation("competition");
 const status=match.confirmed?"done":match.assaults.length?"live":"waiting";
 const result = matchResult(match);
 const winner = result?.kind === "win" ? result.side : null;
 return <button type="button" className={`bc-match bc-match-${status}`} onClick={onClick}>
   <small className={`bc-match-status bc-status-${status}`}>{match.confirmed?tr("resultConfirmed"):match.assaults.length?tr("provisionalScore"):tr("awaitingMatch")}</small>
   <span className={`bc-match-fighter bc-fighter-a ${winner==="a"?"bc-winner":""}`}><AthleteIdentity name={names[match.a]} club={clubs[match.a]} winner={winner==="a"}/><strong>{status==="waiting"?"—":match.score_a}</strong></span>
   <span className={`bc-match-fighter bc-fighter-b ${winner==="b"?"bc-winner":""}`}><AthleteIdentity name={names[match.b]} club={clubs[match.b]} winner={winner==="b"}/><strong>{status==="waiting"?"—":match.score_b}</strong></span>
   <small className="bc-match-footer">{tr("viewDetails")} <span aria-hidden="true">→</span></small>
 </button>;
}
function RoundCard({round,onClick}:{round:Round;onClick:()=>void}){
 const { t: tr } = useTranslation("competition");
 const en = useContext(LanguageContext)?.language === "en";
 const done=round.matches.filter(m=>m.confirmed).length;
 const total=round.matches.length;
 const status=round.closed?"done":round.published?"live":"waiting";
 return <button type="button" className={`bc-round bc-round-${status}`} onClick={onClick}>
   <div className="bc-round-top"><span className="bc-round-number">{String(round.number).padStart(2,"0")}</span><small className={`bc-match-status bc-status-${status}`}>{round.closed?tr("closed"):round.published?tr("inProgress"):tr("draft")}</small></div>
   <strong>{tr("round")} {round.number}</strong><span className="bc-round-count">{en ? `${done} of ${total} matches completed` : `${done} de ${total} confrontos concluídos`}{round.arenas?.length ? ` · ${round.arenas.length} ${round.arenas.length === 1 ? "arena" : "arenas"}` : ""}</span>
   <progress className="bc-round-progress" value={done} max={Math.max(1,total)} aria-label={tr("round") === "Round" ? `Round ${round.number}: ${done} of ${total} matches completed` : `Rodada ${round.number}: ${done} de ${total} confrontos concluídos`}/>
   <small className="bc-round-link">{tr("viewMatches")}</small>
 </button>;
}
function PenaltyCard({ athlete, color, value, onChange }: { athlete: string; color: "amarelo" | "vermelho"; value: number; onChange: (value: number) => void }) {
 const { t: tr } = useTranslation("competition");
  const description = color === "amarelo" ? tr("matchDeduction") : tr("rankingDeduction");
  return <div className={`bc-penalty-card bc-penalty-${color}`}>
    <div className="bc-penalty-label">
      <span className="bc-card-icon" aria-hidden="true" />
      <span><strong>{tr("card")} {tr(color === "amarelo" ? "yellow" : "red")}</strong><small>{description}</small></span>
    </div>
    <div className="bc-penalty-counter" role="group" aria-label={tr("card") === "Card" ? `${tr(color === "amarelo" ? "yellow" : "red")} card deduction — ${athlete}` : `Desconto do cartão ${color} — ${athlete}`}>
      <button type="button" aria-label={tr("card") === "Card" ? `Deduct one more point — ${tr(color === "amarelo" ? "yellow" : "red")} card — ${athlete}` : `Descontar mais um ponto — cartão ${color} — ${athlete}`} disabled={value >= 3} onClick={() => onChange(value + 1)}>−</button>
      <output aria-label={tr("card") === "Card" ? `Points deducted — ${tr(color === "amarelo" ? "yellow" : "red")} card — ${athlete}` : `Pontos descontados — cartão ${color} — ${athlete}`} aria-live="polite">{value ? `−${value}` : "0"}</output>
      <button type="button" aria-label={tr("card") === "Card" ? `Deduct one fewer point — ${tr(color === "amarelo" ? "yellow" : "red")} card — ${athlete}` : `Descontar um ponto a menos — cartão ${color} — ${athlete}`} disabled={value <= 0} onClick={() => onChange(value - 1)}>+</button>
    </div>
  </div>;
}

export function MatchDetail({m,round,phase,names,clubs,admin,act,busy,close,points,timeLimit=180}:{m:Match;round:Round;phase:Phase;names:Record<string,string>;clubs:Record<string,string>;admin:boolean;act:Act;busy:boolean;close:()=>void;points:Competition["state"]["points"];timeLimit?:number}) {
 const { t: tr } = useTranslation("competition");
  const [assaults,setAssaults]=useState<Assault[]>(m.assaults.map(({side,kind,seconds})=>({side,kind,seconds})));
  const [video,setVideo]=useState(m.video);
  const [consent,setConsent]=useState(false);
  const [expired,setExpired]=useState(!!m.time_expired);
  const [outcome,setOutcome]=useState(m.outcome);
  const [yellowA,setYellowA]=useState(m.yellow_a);
  const [yellowB,setYellowB]=useState(m.yellow_b);
  const [redA,setRedA]=useState(m.red_a);
  const [redB,setRedB]=useState(m.red_b);
  const [feedback,setFeedback]=useState<{error:boolean;text:string;cause?:unknown}|null>(null);
  const base={phase,round_number:round.number,match_id:m.id};
  const arena = round.arenas?.find(item => item.number === m.arena_number);
  const result = matchResult(m);
  const editable=admin&&!m.confirmed&&round.published&&!round.closed;
  const pts=(a:Assault)=>(a.kind==="none"||a.kind==="inconclusive")?0:a.kind==="control"?3:points[a.kind];
  const update=(index:number,patch:Partial<Assault>)=>{setFeedback(null);setAssaults(old=>old.map((a,i)=>i===index?{...a,...patch}:a));};
  const score=(side:"a"|"b")=>assaults.filter(a=>a.side===side).reduce((total,a)=>total+pts(a),0)-(side==="a"?yellowA:yellowB);
  const counted=assaults.filter(a=>a.kind!=="inconclusive").length;
  const canConfirm=outcome!=="normal"||expired||counted===7;
  const add=(side:Assault["side"],kind:Assault["kind"])=>{setFeedback(null);setAssaults(old=>[...old,{side,kind,seconds:null}]);};
  const en = useContext(LanguageContext)?.language === "en";
  const save=async(confirmed:boolean)=>{
    if(!editable||busy)return;
    setFeedback(null);
    if(confirmed&&!canConfirm){setFeedback({error:true,text:tr("recordSevenBoundsOrSelectTimeExpired")});return;}
    if(confirmed&&!window.confirm(tr("confirmResultWarning")))return;
    try {
      await act({...base,action:"save_match",assaults:assaults.map(({side,kind,seconds})=>({side,kind,seconds})),time_expired:expired,outcome,confirmed,yellow_a:yellowA,yellow_b:yellowB,red_a:redA,red_b:redB,video:m.video,publication_authorized:false});
      setFeedback({error:false,text:confirmed?tr("resultConfirmedNotice"):tr("provisionalScoreSaved")});
    } catch(err){setFeedback({error:true,text:"",cause:err});}
  };
  const dirty=JSON.stringify({assaults,expired,outcome,yellowA,yellowB,redA,redB})!==JSON.stringify({assaults:m.assaults.map(({side,kind,seconds})=>({side,kind,seconds})),expired:!!m.time_expired,outcome:m.outcome,yellowA:m.yellow_a,yellowB:m.yellow_b,redA:m.red_a,redB:m.red_b});
  const requestClose=()=>{if(busy)return;if((editable&&dirty||admin&&video!==m.video)&&!window.confirm(tr("thereAreUnsavedChangesCloseAnyway")))return;close();};
  const saveVideo=async()=>{setFeedback(null);try{await act({...base,action:"video",video,publication_authorized:consent});setFeedback({error:false,text:tr("videoLinkSaved")});}catch(err){setFeedback({error:true,text:"",cause:err});}};
  return (
    <EditDialog title={tr("matchDetails")} closeLabel={tr("closeMatchDetails")} busy={busy} onClose={requestClose}>
    <section className="bc-detail bc-stack" aria-label={tr("matchInformation")}>
      {result && (
        <div className={`bc-match-result bc-match-result-${result.kind}`} role="status">
          <span className="bc-match-result-icon" aria-hidden="true">
            {result.kind === "win" ? "♛" : result.kind === "draw" ? "=" : "–"}
          </span>
          <div>
            <span className="bc-match-result-label">
              {result.kind === "win" ? tr("matchWinner") : tr("finalResult")}
            </span>
            <strong>
              {result.kind === "win"
                ? names[m[result.side]] ?? tr("winningAthlete")
                : result.kind === "draw" ? tr("draw") : tr("noWinner")}
            </strong>
            {result.kind === "win" && (
              <small className="bc-athlete-school">{(schoolLabel(clubs[m[result.side]]) || tr("schoolNotSpecified"))}</small>
            )}
            <small>
              {result.kind === "win" && result.walkover
                ? tr("walkoverWinOpponentAbsent")
                : result.kind === "absent" ? tr("bothAthletesAbsent")
                : `${en ? "Confirmed score" : "Placar confirmado"}: ${m.score_a} × ${m.score_b}`}
            </small>
          </div>
        </div>
      )}
      <p className="bc-muted">
        {tr(phaseLabel(phase))} · {tr("round")} {round.number}
        {arena && ` · Arena ${arena.number}`}
        {admin && arena?.judge_name && ` · ${tr("judge")}: ${arena.judge_name}`}
      </p>
      <div className="bc-row"><span className="bc-chip">{m.confirmed?tr("resultConfirmed"):editable?tr("editingScore"):m.assaults.length?tr("provisionalScore"):tr("awaitingMatch")}</span>
      {/* <small className="bc-muted">{editable?"O placar abaixo acompanha os assaltos em tempo real.":"Placar registrado"}</small> */}
      </div>
      <div className="bc-score bc-scoreboard" aria-live="polite">
        <div className="bc-score-side bc-side-a"><small>{tr("athleteARed")}</small><AthleteIdentity name={names[m.a]} club={clubs[m.a]}/><strong>{editable?score("a"):m.score_a}</strong></div>
        <span className="bc-versus">×</span>
        <div className="bc-score-side bc-side-b"><small>{tr("athleteBGreen")}</small><AthleteIdentity name={names[m.b]} club={clubs[m.b]}/><strong>{editable?score("b"):m.score_b}</strong></div>
      </div>
      {m.confirmed&&<p className="bc-locked" role="status">{tr("confirmedResultLockedNotice")}</p>}
      {editable?<fieldset className="bc-edit bc-editor" disabled={busy}>
        <div className="bc-row"><h3>{tr("boundsHeading")}</h3><span className="bc-chip">{en ? `${counted} of 7 bounds` : `${counted} de 7 assaltos`}</span></div>
        {/* <p className="bc-muted">Toque na região atingida para registrar a pontuação. O placar é atualizado na hora; salve para publicar o placar provisório.</p> */}
        <div className="bc-quick-grid">
          {(["a","b"] as const).map(side=><div className={`bc-quick-side bc-quick-${side}`} key={side}><AthleteIdentity name={names[m[side]]} club={clubs[m[side]]}/><div className="bc-quick-buttons">{(["limbs","torso","head","control"] as const).map(kind=><button key={kind} type="button" className={`bc-add-${side}`} disabled={counted>=7||assaults.length>=100} onClick={()=>add(side,kind)}>{tr(kinds[kind])} <b>+{kind==="control"?3:points[kind]}</b></button>)}</div></div>)}
        </div>
        <div className="bc-neutral-actions"><button type="button" disabled={counted>=7||assaults.length>=100} onClick={()=>add("none","none")}>{tr("noScore")}</button><button type="button" disabled={counted>=7||assaults.length>=100} onClick={()=>add("none","inconclusive")}>{tr("restartBound")}</button></div>
        <section className="bc-penalties" aria-labelledby="bc-penalties-title"><h3 id="bc-penalties-title">{tr("penaltiesHeading")}</h3>
          <p className="bc-muted bc-penalty-help">{tr("useAndToAdjustEachCardDeductionUp")}</p>
          <div className="bc-penalty-athletes">
            {([{side:"a", yellow:yellowA, red:redA, setYellow:setYellowA, setRed:setRedA}, {side:"b", yellow:yellowB, red:redB, setYellow:setYellowB, setRed:setRedB}] as const).map(({side, yellow, red, setYellow, setRed}) => {
              const athlete = `${names[m[side]]} (${tr("athlete")} ${side.toUpperCase()})`;
              return <section className="bc-penalty-athlete" key={side} aria-label={`${tr("penalties")} ${athlete}`}>
                <strong>{names[m[side]]} <small>· {tr("athleteLabel")} {side.toUpperCase()}</small></strong>
                <PenaltyCard athlete={athlete} color="amarelo" value={yellow} onChange={value => { setFeedback(null); setYellow(value); }} />
                <PenaltyCard athlete={athlete} color="vermelho" value={red} onChange={value => { setFeedback(null); setRed(value); }} />
              </section>;
            })}
          </div>
        </section>
        <h3>{tr("boundLog")}</h3>
        <div className="bc-assault-log">{assaults.map((a,i)=>(<div className="bc-log-row" key={i}>
          <span className="bc-log-number">{i+1}</span>
          <span className={`bc-log-side bc-log-${a.side}`}>{a.side==="none"?tr("noOne"):names[m[a.side]]}</span>
          <span>{tr(kinds[a.kind])}</span><strong className={`bc-points-${a.side}`}>+{pts(a)}</strong>
          <label className="bc-time-field"><span>{tr("timeS")}</span><input aria-label={en ? `Bound ${i+1} time in seconds` : `Tempo do assalto ${i+1} em segundos`} type="number" min={0} max={phase === "rounds" || phase === "finals" ? timeLimit : undefined} step={1} placeholder="—" value={a.seconds??""} onChange={e=>update(i,{seconds:e.target.value===""?null:Number(e.target.value)})}/></label>
          <button type="button" className="bc-remove" aria-label={en ? `Remove bound ${i+1}` : `Remover assalto ${i+1}`} onClick={()=>{setFeedback(null);setAssaults(old=>old.filter((_,j)=>j!==i));}}>{tr("remove")}</button>
        </div>))}{!assaults.length&&<p className="bc-empty">{tr("noBoundsRecorded")}</p>}</div>
        <details className="bc-absences"><summary>{tr("absences")}</summary>
          <label className="bc-penalty-outcome">{tr("result")}<select value={outcome} onChange={e=>{setFeedback(null);setOutcome(e.target.value);}}><option value="normal">{tr("normal")}</option><option value="a_absent">{tr("absenceOf")} {names[m.a]}</option><option value="b_absent">{tr("absenceOf")} {names[m.b]}</option><option value="both_absent">{tr("bothAbsent")}</option></select></label>
        </details>
        <label className="bc-check"><input type="checkbox" checked={expired} onChange={e=>{setFeedback(null);setExpired(e.target.checked);}}/> {tr("timeExpired")}</label>
        {!canConfirm&&<p className="bc-muted">{tr("resultConfirmationRequirements")}</p>}
        <p className="bc-muted">{tr("lastSavedScore")}: {m.score_a} × {m.score_b}</p>
        <div className="bc-actions"><button type="button" disabled={busy} onClick={()=>void save(false)}>{busy?tr("saving"):tr("saveProvisionalScore")}</button><button type="button" className="bc-primary" disabled={busy||!canConfirm} onClick={()=>void save(true)}>{tr("confirmResult")}</button></div>
      </fieldset>:<><h3>{tr("boundHistory")}</h3><div className="bc-table-wrap"><table className="bc-history"><thead><tr><th>{tr("bound")}</th><th className="bc-text-a"><AthleteIdentity name={names[m.a]} club={clubs[m.a]}/></th><th className="bc-text-b"><AthleteIdentity name={names[m.b]} club={clubs[m.b]}/></th><th>{tr("action")}</th><th>{tr("time")}</th></tr></thead><tbody>{m.assaults.map((a,i)=><tr key={i}><td>{i+1}</td><td className={a.side==="a"?"bc-text-a":""}>{a.side==="a"?a.points??pts(a):0}</td><td className={a.side==="b"?"bc-text-b":""}>{a.side==="b"?a.points??pts(a):0}</td><td>{tr(kinds[a.kind])}</td><td>{a.seconds==null?"—":`${a.seconds} s`}</td></tr>)}</tbody></table>{!m.assaults.length&&<p className="bc-muted">{tr("noBoundsRecorded")}</p>}</div></>}
      {feedback&&<p role={feedback.error?"alert":"status"} className={feedback.error?"bc-error":"bc-success"}>{feedback.cause ? competitionErrorMessage(feedback.cause,en) : feedback.text}</p>}
      <div className="bc-video"><h3>{tr("matchVideo")}</h3>{m.video?<a href={m.video} target="_blank" rel="noreferrer">{tr("watchOnYoutube")}</a>:<p className="bc-muted">{tr("videoNotYetAvailable")}</p>}{admin&&<div className="bc-edit"><label>{tr("youtubeLink")}<input type="url" disabled={busy} value={video} placeholder="https://www.youtube.com/watch?v=..." onChange={e=>setVideo(e.target.value)}/></label><label className="bc-check"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> {tr("publicationOfTheVideoIsAuthorized")}</label><button type="button" disabled={busy||!!video&&!consent} onClick={()=>void saveVideo()}>{tr("saveLink")}</button></div>}</div>
    </section>
    </EditDialog>
  );
}
type GenerationRequest = {
  title: string;
  body: Record<string, unknown>;
  matchCount?: number;
  batch?: boolean;
};

export function Manage({
  id, admin, data, act, busy, openMatch,
}: {
  id: number;
  admin: string;
  data: Competition;
  act: Act;
  busy: boolean;
  openMatch: (s: Selection) => void;
}) {
  const { t: tr } = useTranslation("competition");
  const en = useContext(LanguageContext)?.language === "en";
  const { state } = data;
  const [dirtyRevision, setDirtyRevision] = useState<number | null>(null);
  const [blockedRevision, setBlockedRevision] = useState<number | null>(null);
  const [rematchAuthorized, setRematchAuthorized] = useState(false);
  const [participantFilter, setParticipantFilter] = useState("");
  const [generation, setGeneration] = useState<GenerationRequest | null>(null);
  const [publishError, setPublishError] = useState<{ key: string; error: unknown } | null>(null);
  const [roundCountDirty, setRoundCountDirty] = useState(false);
  const arenas = data.available_arenas ?? [];
  const names = Object.fromEntries(state.participants.map(p => [p.id, p.name]));
  const clubs = Object.fromEntries(state.participants.map(p => [p.id, p.club]));
  const last = state.rounds.at(-1);
  const activeCount = state.participants.filter(p => p.active).length;

  const people = [...state.participants]
    .filter(p => `${p.name} ${p.club}`.toLocaleLowerCase("pt-BR")
      .includes(participantFilter.trim().toLocaleLowerCase("pt-BR")))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const run = (body: Record<string, unknown>) => void act(body).catch(() => {});

  async function submitGeneration(request: GenerationRequest, arenaNumbers?: number[]) {
    if (request.body.allow_rematches &&
        (blockedRevision !== data.revision || !rematchAuthorized)) {
      throw new Error("Autorize novamente a exceção desta rodada.");
    }
    try {
      await act({
        ...request.body,
        ...(arenaNumbers === undefined ? {} : { arena_numbers: arenaNumbers }),
      });
      setGeneration(null);
      setBlockedRevision(null);
      setRematchAuthorized(false);
    } catch (error) {
      if (isPairingAuthorizationRequired(error)) {
        setGeneration(null);
        setBlockedRevision(data.revision);
        setRematchAuthorized(false);
      } else {
        throw error;
      }
    }
  }

  function requestGeneration(request: GenerationRequest) {
    if (arenas.length) {
      setGeneration(request);
    } else {
      void submitGeneration(request).catch(() => {});
    }
  }

  function generate(allowRematches = false) {
    requestGeneration({
      title: `Gerar rodada ${state.rounds.length + 1}`,
      body: { action: "generate_round", allow_rematches: allowRematches },
      matchCount: Math.floor(activeCount / 2),
    });
  }

  const qualifyingClosed = !!state.round_count &&
    (state.rounds.length === state.round_count || !!state.qualification_early_finish) &&
    state.rounds.every(r => r.closed);
  const finalsClosed = !!state.finals.length && state.finals.every(r => r.closed);

  return (
    <div className="bc-stack">
      <div className="bc-row">
        <h2>{tr("competitionOperations")}</h2>
        <Link to={`/staff/tournaments/${id}`}>{tr("editInformationAndDocuments")}</Link>
      </div>

      <section className="bc-panel">
        <div className="bc-row">
          <h3>{tr("participants")} · {state.participants.length}</h3>
          <span className="bc-chip">{state.rounds.length ? tr("rosterStarted") : tr("preparation")}</span>
        </div>
        {!state.rounds.length && (
          <CompetitorImport id={id} admin={admin} participants={state.participants} busy={busy} act={act} />
        )}
        <details className="bc-participant-list">
          <summary>{tr("viewParticipants")} ({state.participants.length})</summary>
          <div className="bc-participant-filter">
            <input type="search" aria-label={tr("searchParticipantOrSchool")}
              placeholder={tr("participantSearchPlaceholder")} value={participantFilter}
              onChange={e => setParticipantFilter(e.target.value)} />
          </div>
          <div className="bc-participant-scroll">
            {!people.length && <p className="bc-muted">
              {state.participants.length ? tr("noParticipantsFound") : tr("noParticipantsAdded")}
            </p>}
            {people.map(p => (
              <div className="bc-person" key={p.id}>
                <div><strong>{p.name}</strong><small>{p.club || tr("schoolNotSpecified")}</small></div>
                <button disabled={busy || state.completed || !!state.finals.length || !!last && !last.closed}
                  onClick={() => run({ action: "active", participant_id: p.id, active: !p.active })}>
                  {p.active ? tr("deactivate") : tr("reactivate")}
                </button>
              </div>
            ))}
          </div>
        </details>
      </section>

      <section className="bc-panel">
        <h3>{tr("roundsAndPublication")}</h3>
        {!state.finals.length && !state.qualification_ties.length && !state.qualification_early_finish && (
          <RoundCountSettings roundCount={state.round_count} configuredRoundCount={state.configured_round_count} busy={busy || !!last && !last.closed} act={act} completedRounds={state.rounds.length} onDraftChange={setRoundCountDirty} />
        )}
        {last && !last.closed && <p className="bc-muted">{tr("roundMustCloseBeforeChanges")}</p>}
        {roundCountDirty && <p className="bc-muted">{tr("unsavedChangesBlockGeneration")}</p>}
        <p className="bc-muted">
          {en ? `Qualification: ${state.rounds.length} of ${state.round_count ?? "—"} rounds.` : `Classificatória: ${state.rounds.length} de ${state.round_count ?? "—"} rodadas.`}
          {state.qualification_early_finish ? tr("qualificationEndedEarly") : tr("theCountCanBeChangedBetweenRounds")}
          {tr("finalFormatDescription")}
        </p>
        <div className="bc-arena-operation">
          <div>
            <strong>{arenas.length ? `${arenas.length} ${en ? (arenas.length === 1 ? "configured arena" : "configured arenas") : (arenas.length === 1 ? "arena configurada" : "arenas configuradas")}` : tr("noArenasConfigured")}</strong>
            <small>{arenas.length
              ? tr("chooseArenasWhenGeneratingMatches")
              : tr("roundsWithoutArenaNotice")}</small>
          </div>
          <Link to={`/staff/tournaments/${id}`}>{arenas.length ? tr("editArenas") : tr("configureArenas")} →</Link>
        </div>
        <div className="bc-actions">
          <button className="bc-primary"
            disabled={busy || roundCountDirty || state.completed || !!state.qualification_early_finish || !!last && !last.closed ||
              !!state.round_count && state.rounds.length >= state.round_count ||
              activeCount < (state.rounds.length ? 2 : 4)}
            onClick={() => generate()}>{tr("generateNextRound")}</button>
          {!!state.rounds.length && !qualifyingClosed && !state.finals.length && !state.qualification_ties.length && !state.qualification_early_finish && (
            <button type="button" disabled={busy || roundCountDirty || !last?.closed}
              onClick={() => {
                if (window.confirm(tr("confirmEarlyQualificationEnd"))) {
                  run({ action: "finish_qualification_early", confirm_early_finish: true });
                }
              }}>{tr("endQualificationEarly")}</button>
          )}
          <button disabled={busy || roundCountDirty || !!state.finals.length || !qualifyingClosed}
            onClick={() => requestGeneration({
              title: tr("generateFinals"), body: { action: "generate_finals" }, matchCount: 2, batch: true,
            })}>{tr("generateFinals")}</button>
          <button disabled={busy || roundCountDirty || !!state.qualification_ties.length || !!state.finals.length || !qualifyingClosed}
            onClick={() => requestGeneration({
              title: tr("generateQualificationTieBreak"), body: { action: "generate_ties", phase: "rounds" }, batch: true,
            })}>{tr("generateQualificationTieBreak")}</button>
          <button disabled={busy || !!state.final_ties.length || !finalsClosed}
            onClick={() => requestGeneration({
              title: tr("generateFinalTieBreak"), body: { action: "generate_ties", phase: "finals" }, batch: true,
            })}>{tr("generateFinalTieBreak")}</button>
          <button disabled={busy || state.completed || !finalsClosed}
            onClick={() => run({ action: "publish_results" })}>{tr("publishFinalStandings")}</button>
        </div>

        {blockedRevision === data.revision && (
          <div className="bc-swiss-warning">
            <strong>{tr("pairingWithoutRematchesUnavailable")}</strong>
            <p>{tr("rematchCertificationFailed")}</p>
            <label className="bc-check">
              <input type="checkbox" checked={rematchAuthorized} disabled={busy}
                onChange={e => setRematchAuthorized(e.target.checked)} /> {tr("iAuthorizeTheExceptionForThisRound")}
            </label>
            <button type="button" className="bc-swiss-exception" disabled={busy || !rematchAuthorized}
              onClick={() => generate(true)}>{tr("generateWithExceptionalAuthorization")}</button>
          </div>
        )}

        {(["rounds", "qualification_ties", "finals", "final_ties"] as Phase[]).map(phase =>
          state[phase].map(r => {
            const prior = phase === "rounds" ? undefined : state[phase].filter(previous => previous.number < r.number && !previous.closed).sort((a, b) => a.number - b.number)[0];
            const reason = prior ? (en ? `Close round ${prior.number} of this phase before publishing this round.` : `Encerre a rodada ${prior.number} desta fase antes de publicar esta rodada.`) : undefined;
            const roundKey = `${phase}-${r.number}`;
            return (
            <div className="bc-round-admin" key={`${phase}-${r.number}`}>
              <div className="bc-row">
                <h4>{tr(phaseLabel(phase))} · {tr("round")} {r.number}</h4>
                <span className="bc-chip">{r.closed ? tr("closed") : r.published ? tr("published") : tr("draft")}</span>
              </div>
              {r.bye && <p>{tr("bye")}: {names[r.bye]}</p>}
              <RoundArenaMatches round={r} staff renderMatch={m => (
                <MatchCard key={m.id} match={m} names={names} clubs={clubs}
                  onClick={() => openMatch({ phase, round: r.number, match: m.id })} />
              )} />
              {phase === "rounds" && <>
                <PairingAudit round={r} />
                {!r.published && !r.closed && (
                  <SwissPairingEditor key={`${r.number}-${data.revision}`} round={r}
                    participants={state.participants} prior={state.rounds.filter(previous => previous.number < r.number)}
                    busy={busy} act={act} onDirtyChange={dirty => setDirtyRevision(dirty ? data.revision : null)} />
                )}
              </>}
              <div className="bc-actions">
                {!r.published && (
                  <div className="bc-publish-control">
                    <span title={reason} tabIndex={reason ? 0 : undefined}>
                      <button disabled={busy || !!reason || phase === "rounds" && dirtyRevision === data.revision}
                        aria-describedby={reason ? `publish-reason-${roundKey}` : undefined}
                        onClick={async () => {
                          if (!window.confirm(tr("confirmNamesAndMatchesPublication"))) return;
                          setPublishError(null);
                          try {
                            await act({ action: "publish_round", phase, round_number: r.number, publication_authorized: true });
                          } catch (error) {
                            setPublishError({ key: roundKey, error });
                          }
                        }}>{tr("publishRound")}</button>
                    </span>
                    {reason && <small id={`publish-reason-${roundKey}`} className="bc-muted">{reason}</small>}
                    {publishError?.key === roundKey && <p role="alert" className="bc-error">{competitionErrorMessage(publishError.error, en)}</p>}
                  </div>
                )}
                {!r.closed && (
                  <button disabled={busy || !r.published || !r.matches.every(m => m.confirmed)}
                    onClick={() => run({ action: "close_round", phase, round_number: r.number })}>{tr("closeRound")}</button>
                )}
              </div>
            </div>
          ); })
        )}
      </section>
      {generation && (
        <ArenaGenerationDialog title={generation.title} arenas={arenas}
          initialArenaNumbers={(generation.body.action === "generate_finals" || generation.body.phase === "finals" ? arenas.slice(0, 1) : arenas).map(arena => arena.number)}
          matchCount={generation.matchCount} batch={generation.batch} busy={busy}
          onClose={() => setGeneration(null)}
          onConfirm={arenaNumbers => submitGeneration(generation, arenaNumbers)} />
      )}
    </div>
  );
}
function CompetitionPanel({id,modality,admin,viewerKey,tab}:{id:number;modality:string;admin?:string;viewerKey:string;tab:Tab}){
 const { t: tr } = useTranslation("competition");
 const en = useContext(LanguageContext)?.language === "en";
 const client=useQueryClient();const [round,setRound]=useState<number|null>(null);const [detail,setDetail]=useState<Selection|null>(null);
 const key=["competition",id,modality,viewerKey,admin?"staff":"public"];
 const query=useQuery({queryKey:key,queryFn:({signal})=>getCompetition(id,modality,signal,admin),refetchInterval:admin?false:PUBLIC_COMPETITION_REFRESH_INTERVAL_MS,refetchOnWindowFocus:!admin});
 const mutation=useMutation({onMutate:async()=>{await client.cancelQueries({queryKey:key,exact:true});},mutationFn:(body:Record<string,unknown>)=>{const current=client.getQueryData<Competition>(key);if(!admin||!current)throw new Error("Acesso não autorizado ou dados indisponíveis.");return mutateCompetition(id,modality,admin,{...body,revision:current.revision});},onSuccess:data=>{client.setQueryData(key,data);void client.invalidateQueries({queryKey:["competition",id,modality],predicate:q=>q.queryKey[3]!==viewerKey||q.queryKey[4]!=="staff"});}});
 if(query.isLoading)return <p role="status">{tr("loadingCompetition")}</p>;
 if(query.isError||!query.data)return <div role="alert" className="bc-panel"><p>{competitionErrorMessage(query.error,en)}</p><button onClick={()=>void query.refetch()}>{tr("tryAgain")}</button></div>;
 const data=query.data;const {state}=data;const names=Object.fromEntries(state.participants.map(p=>[p.id,p.name]));const clubs=Object.fromEntries(state.participants.map(p=>[p.id,p.club]));const phase:Phase=tab==="finals"?"finals":"rounds";const tiePhase:Phase=phase==="rounds"?"qualification_ties":"final_ties";const selected=state[phase].find(r=>r.number===round);const detailRound=detail?state[detail.phase].find(r=>r.number===detail.round):undefined;const detailMatch=detailRound?.matches.find(m=>m.id===detail?.match);
 // Admin preview uses staff data; guests only receive published rounds.
 const rows=phase==="rounds"?data.standings:data.final_standings;
 const filtered=selected?(data.round_standings[`${phase}-${selected.number}`]??[]):rows;
 return <>{mutation.isError&&!detail&&<p role="alert" className="bc-error">{competitionErrorMessage(mutation.error,en)}</p>}{tab==="manage"&&admin?<Manage key={`${id}-${modality}-${admin}`} id={id} admin={admin} data={data} act={mutation.mutateAsync} busy={mutation.isPending} openMatch={setDetail}/>:tab==="results"?<section className="bc-panel bc-results"><div className="bc-heading-group"><span className="bc-kicker">{tr("podiumOfficialResults")}</span><h2>{tr("finalStandings")}</h2></div>{state.completed?<><div className="bc-podium">{[1,0,2].map(i=>{const r=data.final_standings[i];return r?<div key={r.id} className={`bc-place place-${i+1}`}><span className="bc-podium-medal" aria-hidden="true">{i+1===1?"♛":i+1===2?"Ⅱ":"Ⅲ"}</span><span className="bc-place-label">{en ? `Place ${i+1}` : `${i+1}º lugar`}</span><strong>{r.name}</strong><small className="bc-podium-club">{r.club}</small></div>:null;})}</div><Ranking rows={data.final_standings} title={tr("officialResults")}/></>:<p className="bc-empty">{tr("podiumUnavailableNotice")}</p>}</section>:<div className="bc-columns"><Ranking rows={filtered} title={selected?(en ? `Round ${selected.number} athletes` : `Atletas da rodada ${selected.number}`):phase==="rounds"?tr("overallStandings"):tr("finalPhaseStandings")}/><section className="bc-panel bc-confrontations"><div className="bc-row"><h2>{selected?`${tr("round")} ${selected.number}`:phase==="rounds"?tr("qualificationRounds"):tr("finalMatches")}</h2>{selected&&<button onClick={()=>setRound(null)}>{tr("backToRounds")}</button>}</div>{selected?<><p className="bc-muted">{tr("statisticsForThisRound")}</p>{selected.bye&&<p>{tr("bye")}: {names[selected.bye]}</p>}<RoundArenaMatches key={`${phase}-${selected.number}`} round={selected} staff={!!admin} renderMatch={m=><MatchCard key={m.id} match={m} names={names} clubs={clubs} onClick={()=>setDetail({phase,round:selected.number,match:m.id})}/>}/></>:phase==="finals"?<div className={`bc-final-grid${state.finals.some(r=>r.arenas?.length)?" bc-final-arenas":""}`}>{state.finals.map(r=><div key={r.number} className="bc-final-round"><RoundCard round={r} onClick={()=>setRound(r.number)}/><RoundArenaMatches round={r} staff={!!admin} renderMatch={m=><MatchCard key={m.id} match={m} names={names} clubs={clubs} onClick={()=>setDetail({phase,round:r.number,match:m.id})}/>}/></div>)}</div>:<div className="bc-round-grid">{state.rounds.map(r=><RoundCard key={r.number} round={r} onClick={()=>setRound(r.number)}/>)}</div>}{!!state[tiePhase].length&&<><h3>{tr("tieBreakMatches")}</h3>{state[tiePhase].map(r=><div key={r.number}><p>{en ? "Extra round" : "Rodada extra"} {r.number}</p><RoundArenaMatches round={r} staff={!!admin} renderMatch={m=><MatchCard key={m.id} match={m} names={names} clubs={clubs} onClick={()=>setDetail({phase:tiePhase,round:r.number,match:m.id})}/>}/></div>)}</>}{!state[phase].length&&<p className="bc-empty">{tr("noMatchesAvailableYet")}</p>}</section></div>}{detail&&detailRound&&detailMatch&&<MatchDetail key={detail.match} m={detailMatch} round={detailRound} phase={detail.phase} names={names} clubs={clubs} admin={tab==="manage"&&!!admin} act={mutation.mutateAsync} busy={mutation.isPending} close={()=>setDetail(null)} points={state.points} timeLimit={data.modalities.find(item=>item.modality===modality)?.match_time_limit_seconds ?? 180}/>}</>;
}
const areas: {id:Tab;title:string;description:string;symbol:string}[] = [
 {id:"rounds",title:"qualificationPhase",description:"standingsRoundsAndMatches",symbol:"☷"},
 {id:"finals",title:"finalPhase",description:"matchesBetweenQualifiedAthletes",symbol:"⚔"},
 {id:"results",title:"finalStandings",description:"podiumAndOfficialResults",symbol:"♛"},
 {id:"manage",title:"manage",description:"participantsPairingsAndResults",symbol:"⚙"},
];

function DocumentLink({id,doc,account}:{id:number;doc:TournamentDocument;account?:string}){
 const { t: tr } = useTranslation("competition");
 const [status,setStatus]=useState<"ready"|"loading"|"error">("ready");
 async function open(){if(status==="loading")return;const tab=window.open("about:blank","_blank");if(!tab){setStatus("error");return;}tab.opener=null;setStatus("loading");let url="";
  try{const blob=await getDocumentBlob(id,doc,undefined,account);if(tab.closed)throw new Error("Aba fechada");url=URL.createObjectURL(blob);tab.location.replace(url);const timer=window.setInterval(()=>{if(tab.closed){window.clearInterval(timer);URL.revokeObjectURL(url);}},1000);setStatus("ready");}catch{if(url)URL.revokeObjectURL(url);tab.close();setStatus("error");}}
 return <div className="bc-doc-item"><button type="button" className="bc-doc-link" disabled={status==="loading"} onClick={()=>void open()}><span className="bc-doc-type">{doc.content_type==="application/pdf"?"PDF":"IMG"}</span><span><strong>{doc.purpose==="rules"?tr("technicalRules"):doc.title}</strong><small>{status==="loading"?tr("opening"):doc.original_file_name}</small></span><span aria-hidden="true">↗</span></button>{status==="error"&&<small role="alert">{tr("couldNotOpenPleaseTryAgain")}</small>}</div>;
}
function TournamentOverview({
  t,
  account,
  viewerKey,
  canManage,
  onOpen,
}: {
  t: Overview;
  account?: string;
  viewerKey: string;
  canManage: boolean;
  onOpen: (tab: Tab) => void;
}) {
 const { t: tr } = useTranslation("competition");
 const policy=useQuery({queryKey:["bc-policy-documents",t.id,viewerKey],queryFn:({signal})=>getPolicyDocuments(t.id,signal)});
 const additional=useQuery({queryKey:["bc-additional-documents",t.id,viewerKey],queryFn:({signal})=>getAdditionalDocuments(t.id,account!,signal),enabled:!!account});
 const results=useQueries({queries:t.modalities.map(m=>({queryKey:["competition",t.id,m.modality,viewerKey,"public"],queryFn:({signal}:{signal:AbortSignal})=>getCompetition(t.id,m.modality,signal),refetchInterval:PUBLIC_COMPETITION_REFRESH_INTERVAL_MS}))});
 const docs=[...Object.entries(policy.data??{}).filter(([purpose])=>purpose==="rules").map(([,doc])=>({...doc,purpose:"rules" as const})),...(additional.data??[])];
 const isCover=(d:TournamentDocument)=>d.title.trim().toLocaleLowerCase("pt-BR")==="capa do torneio";
 const published=t.modalities.flatMap((m,i)=>{const data=results[i]?.data;return data?.state.completed?[{label:(labels[m.modality] ? tr(labels[m.modality]) : m.modality),rows:data.final_standings.slice(0,3)}]:[];});
 return <div className="bc-home-grid"><div className="bc-stack"><section className="bc-panel bc-overview-info"><div className="bc-heading-group"><span className="bc-kicker">{tr("generalInformation")}</span><h2>{tr("aboutTheTournament")}</h2></div><TournamentCover id={t.id} name={t.name} startsAt={t.starts_at} viewerKey={viewerKey} overview/><p className="bc-description">{t.description||tr("descriptionNotYetAvailable")}</p>{t.location&&<p className="bc-muted">{tr("location")}: {t.location}</p>}<h3 className="bc-doc-heading">{tr("tournamentDocuments")}</h3>{docs.filter(d=>!isCover(d)).map(doc=><DocumentLink key={`${doc.purpose??"additional"}:${doc.id}`} id={t.id} doc={doc} account={account}/>)}{(policy.isLoading||!!account&&additional.isLoading)&&<p className="bc-muted" role="status">{tr("loadingDocuments")}</p>}{(policy.isError||!!account&&additional.isError)&&<p role="alert" className="bc-error">{tr("someDocumentsCouldNotBeLoaded")}</p>}{!account&&<p className="bc-muted"><Link to="/account/sign-in">{tr("signIn")}</Link> {tr("signInForScheduleAndDocuments")}</p>}{!!account&&!docs.filter(d=>!isCover(d)).length&&!policy.isLoading&&!additional.isLoading&&!policy.isError&&!additional.isError&&<p className="bc-muted">{tr("noDocumentsPublished")}</p>}</section><section className="bc-panel bc-home-results"><div className="bc-heading-group"><span className="bc-kicker">{tr("hallOfChampions")}</span><h2>{tr("podiumsByDiscipline")}</h2></div>{published.map(p=><div className="bc-home-podium" key={p.label}><h3>{p.label}</h3><ol>{p.rows.map((r,i)=><li key={r.id}><span className={`bc-medal bc-medal-${i+1}`}>{i+1}º</span><span><strong>{r.name}</strong><small>{r.club}</small></span></li>)}</ol></div>)}{!published.length&&<p className="bc-muted">{results.some(q=>q.isLoading)?tr("loadingResults"):results.some(q=>q.isError)?tr("couldNotLoadAllResults"):tr("podiumPublicationNotice")}</p>}</section></div><aside className="bc-stack bc-home-actions"><h2>{tr("competitions")}</h2>{areas.filter(a=>a.id!=="manage"||canManage).map(a=><button key={a.id} type="button" className={`bc-area bc-area-${a.id} ${a.id==="manage"?"bc-area-admin":""}`} onClick={()=>onOpen(a.id)}><span className="bc-area-symbol" aria-hidden="true">{a.symbol}</span><span><strong>{tr(a.title)}</strong><small>{tr(a.description)}</small></span><span aria-hidden="true">→</span></button>)}</aside></div>;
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
  const tab = admin ? "manage" : areas.find(a => a.id === requested && a.id !== "manage")?.id;
  const Container = admin ? "section" : "main";
  const backPath = admin ? `/staff/tournaments/${id}` : "/tournaments";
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
          {!tab && <div className="bc-hero-tags">{t.modalities.map(m => <span key={m.modality}>{(labels[m.modality] ? tr(labels[m.modality]) : m.modality)}</span>)}</div>}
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
                pathname: `/staff/tournaments/${id}/competition`,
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
              <h2>{admin ? tr("manageMatches") : tr(areas.find(a => a.id === tab)?.title ?? "")}</h2>
            </div>
            {admin ? <Link to={`/tournaments/${id}`}>{tr("viewPublicPage")}</Link> : <button type="button" onClick={() => choose(undefined,current)}>{tr("tournamentOverview")}</button>}
          </div>
          {!current ? (
            <section className="bc-panel">
              <p>{tr("disciplinesHaveNotBeenConfiguredYet")}</p>
              {admin && <Link to={backPath}>{tr("configureTournament")}</Link>}
            </section>
          ) : (
            <>
              <div className="bc-modality">
                <label><span>{tr("discipline")}</span><select value={current} onChange={e => choose(tab,e.target.value)}>{t.modalities.map(m => <option value={m.modality} key={m.modality}>{(labels[m.modality] ? tr(labels[m.modality]) : m.modality)}</option>)}</select></label>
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
