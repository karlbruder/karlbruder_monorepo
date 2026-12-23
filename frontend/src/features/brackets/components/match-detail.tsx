import { useState } from "react";
import { useTranslation } from "react-i18next";
import { competitionErrorKey } from "@/features/brackets/utils/competition-errors";
import type { MatchExchange, Competition, Match, Phase, Round } from "@/features/brackets/api/competition";
import { AthleteIdentity } from "@/features/brackets/components/athlete-identity";
import { matchResult } from "@/features/brackets/utils/match-result";
import { EditDialog } from "@/components/edit-dialog";
import { exchangeKinds, clubLabel, phaseLabel, type Act } from "@/features/brackets/utils/competition-view";

function PenaltyCard({ athlete, color, value, onChange }: { athlete: string; color: "amarelo" | "vermelho"; value: number; onChange: (value: number) => void }) {
 const { t: tr } = useTranslation("competition");
  const description = color === "amarelo" ? tr("matchDeduction") : tr("rankingDeduction");
  return <div className={`bc-penalty-card bc-penalty-${color}`}>
    <div className="bc-penalty-label">
      <span className="bc-card-icon" aria-hidden="true" />
      <span><strong>{tr("card")} {tr(color === "amarelo" ? "yellow" : "red")}</strong><small>{description}</small></span>
    </div>
    <div className="bc-penalty-counter" role="group" aria-label={tr("cardDeductionAria", { color: tr(color === "amarelo" ? "yellow" : "red"), athlete })}>
      <button type="button" aria-label={tr("cardDeductMoreAria", { color: tr(color === "amarelo" ? "yellow" : "red"), athlete })} disabled={value >= 3} onClick={() => onChange(value + 1)}>−</button>
      <output aria-label={tr("cardDeductedAria", { color: tr(color === "amarelo" ? "yellow" : "red"), athlete })} aria-live="polite">{value ? `−${value}` : "0"}</output>
      <button type="button" aria-label={tr("cardDeductLessAria", { color: tr(color === "amarelo" ? "yellow" : "red"), athlete })} disabled={value <= 0} onClick={() => onChange(value - 1)}>+</button>
    </div>
  </div>;
}

export function MatchDetail({m,round,phase,names,clubs,admin,act,busy,close,points,timeLimit=180}:{m:Match;round:Round;phase:Phase;names:Record<string,string>;clubs:Record<string,string>;admin:boolean;act:Act;busy:boolean;close:()=>void;points:Competition["state"]["points"];timeLimit?:number}) {
 const { t: tr } = useTranslation("competition");
 const { t: tErrors } = useTranslation("competitionErrors");
  const [exchanges,setExchanges]=useState<MatchExchange[]>(m.exchanges.map(({side,kind,seconds})=>({side,kind,seconds})));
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
  const limit = round.max_exchanges_per_match ?? 7;
  const control = round.control_points ?? 3;
  const pts=(a:MatchExchange)=>(a.kind==="none"||a.kind==="inconclusive")?0:a.kind==="control"?control:points[a.kind];
  const update=(index:number,patch:Partial<MatchExchange>)=>{setFeedback(null);setExchanges(old=>old.map((a,i)=>i===index?{...a,...patch}:a));};
  const score=(side:"a"|"b")=>exchanges.filter(a=>a.side===side).reduce((total,a)=>total+pts(a),0)-(side==="a"?yellowA:yellowB);
  const counted=exchanges.filter(a=>a.kind!=="inconclusive").length;
  const canConfirm=outcome!=="normal"||expired||counted===limit;
  const add=(side:MatchExchange["side"],kind:MatchExchange["kind"])=>{setFeedback(null);setExchanges(old=>[...old,{side,kind,seconds:null}]);};
  const save=async(confirmed:boolean)=>{
    if(!editable||busy)return;
    setFeedback(null);
    if(confirmed&&!canConfirm){setFeedback({error:true,text:tr("reachExchangeLimitOrSelectTimeExpired")});return;}
    if(confirmed&&!window.confirm(tr("confirmResultWarning")))return;
    try {
      await act({...base,action:"save_match",exchanges:exchanges.map(({side,kind,seconds})=>({side,kind,seconds})),time_expired:expired,outcome,confirmed,yellow_a:yellowA,yellow_b:yellowB,red_a:redA,red_b:redB,video:m.video,publication_authorized:false});
      setFeedback({error:false,text:confirmed?tr("resultConfirmedNotice"):tr("provisionalScoreSaved")});
    } catch(err){setFeedback({error:true,text:"",cause:err});}
  };
  const dirty=JSON.stringify({exchanges,expired,outcome,yellowA,yellowB,redA,redB})!==JSON.stringify({exchanges:m.exchanges.map(({side,kind,seconds})=>({side,kind,seconds})),expired:!!m.time_expired,outcome:m.outcome,yellowA:m.yellow_a,yellowB:m.yellow_b,redA:m.red_a,redB:m.red_b});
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
              <small className="bc-athlete-club">{(clubLabel(clubs[m[result.side]]) || tr("clubNotSpecified"))}</small>
            )}
            <small>
              {result.kind === "win" && result.walkover
                ? tr("walkoverWinOpponentAbsent")
                : result.kind === "absent" ? tr("bothAthletesAbsent")
                : `${tr("confirmedScore")}: ${m.score_a} × ${m.score_b}`}
            </small>
          </div>
        </div>
      )}
      <p className="bc-muted">
        {tr(phaseLabel(phase))} · {tr("round")} {round.number}
        {arena && ` · Arena ${arena.number}`}
        {admin && arena?.judge_name && ` · ${tr("judge")}: ${arena.judge_name}`}
      </p>
      <div className="bc-row"><span className="bc-chip">{m.confirmed?tr("resultConfirmed"):editable?tr("editingScore"):m.exchanges.length?tr("provisionalScore"):tr("awaitingMatch")}</span>
      {/* <small className="bc-muted">{editable?"O placar abaixo acompanha os assaltos em tempo real.":"Placar registrado"}</small> */}
      </div>
      <div className="bc-score bc-scoreboard" aria-live="polite">
        <div className="bc-score-side bc-side-a"><small>{tr("athleteARed")}</small><AthleteIdentity name={names[m.a]} club={clubs[m.a]}/><strong>{editable?score("a"):m.score_a}</strong></div>
        <span className="bc-versus">×</span>
        <div className="bc-score-side bc-side-b"><small>{tr("athleteBGreen")}</small><AthleteIdentity name={names[m.b]} club={clubs[m.b]}/><strong>{editable?score("b"):m.score_b}</strong></div>
      </div>
      {m.confirmed&&<p className="bc-locked" role="status">{tr("confirmedResultLockedNotice")}</p>}
      {editable?<fieldset className="bc-edit bc-editor" disabled={busy}>
        <div className="bc-row"><h3>{tr("exchangesHeading")}</h3><span className="bc-chip">{tr("exchangesCounted", { counted, limit })}</span></div>
        {/* <p className="bc-muted">Toque na região atingida para registrar a pontuação. O placar é atualizado na hora; salve para publicar o placar provisório.</p> */}
        <div className="bc-quick-grid">
          {(["a","b"] as const).map(side=><div className={`bc-quick-side bc-quick-${side}`} key={side}><AthleteIdentity name={names[m[side]]} club={clubs[m[side]]}/><div className="bc-quick-buttons">{(["limbs","torso","head","control"] as const).map(kind=><button key={kind} type="button" className={`bc-add-${side}`} disabled={counted>=limit} onClick={()=>add(side,kind)}>{tr(exchangeKinds[kind])} <b>+{kind==="control"?control:points[kind]}</b></button>)}</div></div>)}
        </div>
        <div className="bc-neutral-actions"><button type="button" disabled={counted>=limit} onClick={()=>add("none","none")}>{tr("noScore")}</button><button type="button" disabled={counted>=limit} onClick={()=>add("none","inconclusive")}>{tr("restartExchange")}</button></div>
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
        <h3>{tr("exchangeLog")}</h3>
        <div className="bc-exchange-log">{exchanges.map((a,i)=>(<div className="bc-log-row" key={i}>
          <span className="bc-log-number">{i+1}</span>
          <span className={`bc-log-side bc-log-${a.side}`}>{a.side==="none"?tr("noOne"):names[m[a.side]]}</span>
          <span>{tr(exchangeKinds[a.kind])}</span><strong className={`bc-points-${a.side}`}>+{pts(a)}</strong>
          <label className="bc-time-field"><span>{tr("timeS")}</span><input aria-label={tr("exchangeTimeAria", { number: i+1 })} type="number" min={0} max={timeLimit} step={1} placeholder="—" value={a.seconds??""} onChange={e=>update(i,{seconds:e.target.value===""?null:Number(e.target.value)})}/></label>
          <button type="button" className="bc-remove" aria-label={tr("removeExchangeAria", { number: i+1 })} onClick={()=>{setFeedback(null);setExchanges(old=>old.filter((_,j)=>j!==i));}}>{tr("remove")}</button>
        </div>))}{!exchanges.length&&<p className="bc-empty">{tr("noExchangesRecorded")}</p>}</div>
        <details className="bc-absences"><summary>{tr("absences")}</summary>
          <label className="bc-penalty-outcome">{tr("result")}<select value={outcome} onChange={e=>{setFeedback(null);setOutcome(e.target.value);}}><option value="normal">{tr("normal")}</option><option value="a_absent">{tr("absenceOf")} {names[m.a]}</option><option value="b_absent">{tr("absenceOf")} {names[m.b]}</option><option value="both_absent">{tr("bothAbsent")}</option></select></label>
        </details>
        <label className="bc-check"><input type="checkbox" checked={expired} onChange={e=>{setFeedback(null);setExpired(e.target.checked);}}/> {tr("timeExpired")}</label>
        {!canConfirm&&<p className="bc-muted">{tr("resultConfirmationRequirements")}</p>}
        <p className="bc-muted">{tr("lastSavedScore")}: {m.score_a} × {m.score_b}</p>
        <div className="bc-actions"><button type="button" disabled={busy} onClick={()=>void save(false)}>{busy?tr("saving"):tr("saveProvisionalScore")}</button><button type="button" className="bc-primary" disabled={busy||!canConfirm} onClick={()=>void save(true)}>{tr("confirmResult")}</button></div>
      </fieldset>:<><h3>{tr("exchangeHistory")}</h3><div className="bc-table-wrap"><table className="bc-history"><thead><tr><th>{tr("exchange")}</th><th className="bc-text-a"><AthleteIdentity name={names[m.a]} club={clubs[m.a]}/></th><th className="bc-text-b"><AthleteIdentity name={names[m.b]} club={clubs[m.b]}/></th><th>{tr("action")}</th><th>{tr("time")}</th></tr></thead><tbody>{m.exchanges.map((a,i)=><tr key={i}><td>{i+1}</td><td className={a.side==="a"?"bc-text-a":""}>{a.side==="a"?a.points??pts(a):0}</td><td className={a.side==="b"?"bc-text-b":""}>{a.side==="b"?a.points??pts(a):0}</td><td>{tr(exchangeKinds[a.kind])}</td><td>{a.seconds==null?"—":`${a.seconds} s`}</td></tr>)}</tbody></table>{!m.exchanges.length&&<p className="bc-muted">{tr("noExchangesRecorded")}</p>}</div></>}
      {feedback&&<p role={feedback.error?"alert":"status"} className={feedback.error?"bc-error":"bc-success"}>{feedback.cause ? tErrors(competitionErrorKey(feedback.cause)) : feedback.text}</p>}
      <div className="bc-video"><h3>{tr("matchVideo")}</h3>{m.video?<a href={m.video} target="_blank" rel="noreferrer">{tr("watchOnYoutube")}</a>:<p className="bc-muted">{tr("videoNotYetAvailable")}</p>}{admin&&<div className="bc-edit"><label>{tr("youtubeLink")}<input type="url" disabled={busy} value={video} placeholder="https://www.youtube.com/watch?v=..." onChange={e=>setVideo(e.target.value)}/></label><label className="bc-check"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> {tr("publicationOfTheVideoIsAuthorized")}</label><button type="button" disabled={busy||!!video&&!consent} onClick={()=>void saveVideo()}>{tr("saveLink")}</button></div>}</div>
    </section>
    </EditDialog>
  );
}
