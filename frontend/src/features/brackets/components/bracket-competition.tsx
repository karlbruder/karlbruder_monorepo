import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient, useQueries } from "@tanstack/react-query";
import { getOverview, getCompetition, getRegistrations, mutateCompetition, type Competition, type Standing, type Match, type Round, type Phase, type Assault, type Overview, type TournamentDocument, getPolicyDocuments, getAdditionalDocuments, getDocumentBlob } from "@/features/brackets/api/competition";
import { EditDialog } from "@/components/edit-dialog";
import "@/features/brackets/styles/bracket-competition.css";

const labels:Record<string,string>={longsword:"Espada longa",sabre:"Sabre",rapier:"Rapieira",rapier_dagger:"Rapieira e adaga",singlestick:"Singlestick",sword_buckler:"Espada e broquel",sidesword:"Espada de lado"};
const kinds:Record<Assault["kind"],string>={limbs:"Membros",torso:"Tronco",head:"Cabeça",control:"Golpe com controle",none:"Sem pontuação",inconclusive:"Inconclusivo / reinício"};
type Tab="rounds"|"finals"|"results"|"manage";
type Selection={phase:Phase;round:number;match:string};
type Act=(body:Record<string,unknown>)=>Promise<unknown>;
const phaseLabel=(p:Phase)=>({rounds:"Classificatória",finals:"Final",qualification_ties:"Desempate classificatório",final_ties:"Desempate final"}[p]);
const format=(units:number)=>(units/42).toLocaleString("pt-BR",{maximumFractionDigits:2});

function Ranking({rows,title}:{rows:Standing[];title:string}){
 const [sort,setSort]=useState(title==="Resultados oficiais"?"ranking":"balance");
 const ordered=sort==="balance"?[...rows].sort((a,b)=>b.balance-a.balance||b.units-a.units):rows;
 return <section className="bc-panel bc-ranking">
   <div className="bc-row"><div className="bc-heading-group"><span className="bc-kicker">Desempenho · {rows.length} atletas</span><h2>{title}</h2></div><label className="bc-inline">Ordenar por <select value={sort} onChange={e=>setSort(e.target.value)}><option value="balance">Saldo de pontos</option><option value="ranking">Ranking oficial</option></select></label></div>
   <p className="bc-muted">A classificação oficial utiliza pontos de ranking, não o saldo.</p>
   <div className="bc-table-wrap"><table><thead><tr><th scope="col">#</th><th scope="col">Atleta</th><th scope="col" title="Pontos feitos">PF</th><th scope="col" title="Pontos tomados">PT</th><th scope="col" title="Vitórias">V</th><th scope="col" title="Derrotas">D</th><th scope="col" title="Empates">E</th><th scope="col">Saldo</th><th scope="col">Ranking</th></tr></thead><tbody>{ordered.map((r,i)=><tr key={r.id}><td><span className="bc-rank-position">{i+1}</span></td><td><strong>{r.name}</strong><small>{r.club}{!r.active?" · Inativo":""}</small></td><td>{r.for}</td><td>{r.against}</td><td className="bc-stat-win">{r.wins}</td><td className="bc-stat-loss">{r.losses}</td><td>{r.draws}</td><td><span className={`bc-balance ${r.balance>0?"positive":r.balance<0?"negative":"neutral"}`}>{r.balance>0?`+${r.balance}`:r.balance}</span></td><td><b className="bc-rank-units">{format(r.units)}</b></td></tr>)}</tbody></table>{!rows.length&&<p className="bc-empty">Nenhum participante publicado.</p>}</div>
   <small className="bc-muted">PF: pontos feitos · PT: pontos tomados · V: vitórias · D: derrotas · E: empates</small>
 </section>;
}
function MatchCard({match,names,onClick}:{match:Match;names:Record<string,string>;onClick:()=>void}){
 const status=match.confirmed?"done":match.assaults.length?"live":"waiting";
 const played=match.outcome==="normal";
 const winner=match.confirmed&&played?(match.score_a>match.score_b?"a":match.score_b>match.score_a?"b":null):null;
 return <button type="button" className={`bc-match bc-match-${status}`} onClick={onClick}>
   <small className={`bc-match-status bc-status-${status}`}>{match.confirmed?"Resultado confirmado":match.assaults.length?"Placar provisório":"Aguardando combate"}</small>
   <span className={`bc-match-fighter bc-fighter-a ${winner==="a"?"bc-winner":""}`}><b>{names[match.a]}{winner==="a"&&<em>Vencedor</em>}</b><strong>{status==="waiting"?"—":match.score_a}</strong></span>
   <span className={`bc-match-fighter bc-fighter-b ${winner==="b"?"bc-winner":""}`}><b>{names[match.b]}{winner==="b"&&<em>Vencedor</em>}</b><strong>{status==="waiting"?"—":match.score_b}</strong></span>
   <small className="bc-match-footer">Ver detalhes <span aria-hidden="true">→</span></small>
 </button>;
}
function RoundCard({round,onClick}:{round:Round;onClick:()=>void}){
 const done=round.matches.filter(m=>m.confirmed).length;
 const total=round.matches.length;
 const status=round.closed?"done":round.published?"live":"waiting";
 return <button type="button" className={`bc-round bc-round-${status}`} onClick={onClick}>
   <div className="bc-round-top"><span className="bc-round-number">{String(round.number).padStart(2,"0")}</span><small className={`bc-match-status bc-status-${status}`}>{round.closed?"Encerrada":round.published?"Em andamento":"Rascunho"}</small></div>
   <strong>Rodada {round.number}</strong><span className="bc-round-count">{done} de {total} confrontos concluídos</span>
   <progress className="bc-round-progress" value={done} max={Math.max(1,total)} aria-label={`Rodada ${round.number}: ${done} de ${total} confrontos concluídos`}/>
   <small className="bc-round-link">Ver confrontos →</small>
 </button>;
}
function MatchDetail({m,round,phase,names,admin,act,busy,close,points}:{m:Match;round:Round;phase:Phase;names:Record<string,string>;admin:boolean;act:Act;busy:boolean;close:()=>void;points:Competition["state"]["points"]}) {
  const [assaults,setAssaults]=useState<Assault[]>(m.assaults.map(({side,kind,seconds})=>({side,kind,seconds})));
  const [video,setVideo]=useState(m.video);
  const [consent,setConsent]=useState(false);
  const [expired,setExpired]=useState(!!m.time_expired);
  const [outcome,setOutcome]=useState(m.outcome);
  const [yellowA,setYellowA]=useState(m.yellow_a);
  const [yellowB,setYellowB]=useState(m.yellow_b);
  const [redA,setRedA]=useState(m.red_a);
  const [redB,setRedB]=useState(m.red_b);
  const [feedback,setFeedback]=useState<{error:boolean;text:string}|null>(null);
  const base={phase,round_number:round.number,match_id:m.id};
  const editable=admin&&!m.confirmed&&round.published&&!round.closed;
  const pts=(a:Assault)=>(a.kind==="none"||a.kind==="inconclusive")?0:a.kind==="control"?3:points[a.kind];
  const update=(index:number,patch:Partial<Assault>)=>{setFeedback(null);setAssaults(old=>old.map((a,i)=>i===index?{...a,...patch}:a));};
  const score=(side:"a"|"b")=>assaults.filter(a=>a.side===side).reduce((total,a)=>total+pts(a),0)-(side==="a"?yellowA:yellowB);
  const counted=assaults.filter(a=>a.kind!=="inconclusive").length;
  const canConfirm=outcome!=="normal"||expired||counted===7;
  const add=(side:Assault["side"],kind:Assault["kind"])=>{setFeedback(null);setAssaults(old=>[...old,{side,kind,seconds:null}]);};
  const errorText=(err:unknown)=>err instanceof Error?err.message:"Não foi possível salvar. Tente novamente.";
  const save=async(confirmed:boolean)=>{
    if(!editable||busy)return;
    setFeedback(null);
    if(confirmed&&!canConfirm){setFeedback({error:true,text:"Registre sete assaltos ou marque encerramento por tempo."});return;}
    if(confirmed&&!window.confirm("Confirmar resultado? O placar e os assaltos não poderão mais ser editados."))return;
    try {
      await act({...base,action:"save_match",assaults:assaults.map(({side,kind,seconds})=>({side,kind,seconds})),time_expired:expired,outcome,confirmed,yellow_a:yellowA,yellow_b:yellowB,red_a:redA,red_b:redB,video:m.video,publication_authorized:false});
      setFeedback({error:false,text:confirmed?"Resultado confirmado.":"Placar provisório salvo."});
    } catch(err){setFeedback({error:true,text:errorText(err)});}
  };
  const dirty=JSON.stringify({assaults,expired,outcome,yellowA,yellowB,redA,redB})!==JSON.stringify({assaults:m.assaults.map(({side,kind,seconds})=>({side,kind,seconds})),expired:!!m.time_expired,outcome:m.outcome,yellowA:m.yellow_a,yellowB:m.yellow_b,redA:m.red_a,redB:m.red_b});
  const requestClose=()=>{if(busy)return;if((editable&&dirty||admin&&video!==m.video)&&!window.confirm("Há alterações não salvas. Fechar mesmo assim?"))return;close();};
  const saveVideo=async()=>{setFeedback(null);try{await act({...base,action:"video",video,publication_authorized:consent});setFeedback({error:false,text:"Link do vídeo salvo."});}catch(err){setFeedback({error:true,text:errorText(err)});}};
  return (
    <EditDialog title="Detalhes da luta" closeLabel="Fechar detalhes da luta" busy={busy} onClose={requestClose}>
    <section className="bc-detail bc-stack" aria-label="Dados da luta">
      <p className="bc-muted">{phaseLabel(phase)} · Rodada {round.number}</p>
      <div className="bc-row"><span className="bc-chip">{m.confirmed?"Resultado confirmado":editable?"Placar em edição":m.assaults.length?"Placar provisório":"Aguardando combate"}</span><small className="bc-muted">{editable?"O placar abaixo acompanha os assaltos em tempo real.":"Placar registrado"}</small></div>
      <div className="bc-score bc-scoreboard" aria-live="polite">
        <div className="bc-score-side bc-side-a"><small>Atleta A · Vermelho</small><b>{names[m.a]}</b><strong>{editable?score("a"):m.score_a}</strong></div>
        <span className="bc-versus">×</span>
        <div className="bc-score-side bc-side-b"><small>Atleta B · Verde</small><b>{names[m.b]}</b><strong>{editable?score("b"):m.score_b}</strong></div>
      </div>
      {m.confirmed&&<p className="bc-locked" role="status">Resultado confirmado. Placar, assaltos e penalidades bloqueados. O vídeo ainda pode ser atualizado por um administrador.</p>}
      {editable?<fieldset className="bc-edit bc-editor" disabled={busy}>
        <div className="bc-row"><h3>Assaltos</h3><span className="bc-chip">{counted} de 7 assaltos</span></div>
        <p className="bc-muted">Toque na região atingida para registrar a pontuação. O placar é atualizado na hora; salve para publicar o placar provisório.</p>
        <div className="bc-quick-grid">
          {(["a","b"] as const).map(side=><div className={`bc-quick-side bc-quick-${side}`} key={side}><strong>{names[m[side]]}</strong><div className="bc-quick-buttons">{(["limbs","torso","head","control"] as const).map(kind=><button key={kind} type="button" className={`bc-add-${side}`} disabled={counted>=7||assaults.length>=100} onClick={()=>add(side,kind)}>{kinds[kind]} <b>+{kind==="control"?3:points[kind]}</b></button>)}</div></div>)}
        </div>
        <div className="bc-neutral-actions"><button type="button" disabled={counted>=7||assaults.length>=100} onClick={()=>add("none","none")}>Sem pontuação</button><button type="button" disabled={counted>=7||assaults.length>=100} onClick={()=>add("none","inconclusive")}>Reiniciar assalto</button></div>
        <h3>Registro de assaltos</h3>
        <div className="bc-assault-log">{assaults.map((a,i)=>(<div className="bc-log-row" key={i}>
          <span className="bc-log-number">{i+1}</span>
          <span className={`bc-log-side bc-log-${a.side}`}>{a.side==="none"?"Ninguém":names[m[a.side]]}</span>
          <span>{kinds[a.kind]}</span><strong className={`bc-points-${a.side}`}>+{pts(a)}</strong>
          <label className="bc-time-field"><span>Tempo (s)</span><input aria-label={`Tempo do assalto ${i+1} em segundos`} type="number" min={0} max={120} step={1} placeholder="—" value={a.seconds??""} onChange={e=>update(i,{seconds:e.target.value===""?null:Number(e.target.value)})}/></label>
          <button type="button" className="bc-remove" aria-label={`Remover assalto ${i+1}`} onClick={()=>{setFeedback(null);setAssaults(old=>old.filter((_,j)=>j!==i));}}>Remover</button>
        </div>))}{!assaults.length&&<p className="bc-empty">Nenhum assalto registrado.</p>}</div>
        <details className="bc-penalties"><summary>Penalidades e ausências</summary><div className="bc-fields"><label>Desconto no combate — {names[m.a]}<input type="number" min={0} max={3} value={yellowA} onChange={e=>{setFeedback(null);setYellowA(Number(e.target.value));}}/></label><label>Desconto no combate — {names[m.b]}<input type="number" min={0} max={3} value={yellowB} onChange={e=>{setFeedback(null);setYellowB(Number(e.target.value));}}/></label><label>Desconto no ranking — {names[m.a]}<input type="number" min={0} max={3} value={redA} onChange={e=>{setFeedback(null);setRedA(Number(e.target.value));}}/></label><label>Desconto no ranking — {names[m.b]}<input type="number" min={0} max={3} value={redB} onChange={e=>{setFeedback(null);setRedB(Number(e.target.value));}}/></label><label>Resultado<select value={outcome} onChange={e=>{setFeedback(null);setOutcome(e.target.value);}}><option value="normal">Normal</option><option value="a_absent">Ausência de {names[m.a]}</option><option value="b_absent">Ausência de {names[m.b]}</option><option value="both_absent">Ausência de ambos</option></select></label></div></details>
        <label className="bc-check"><input type="checkbox" checked={expired} onChange={e=>{setFeedback(null);setExpired(e.target.checked);}}/> Encerramento por tempo</label>
        {!canConfirm&&<p className="bc-muted">Para confirmar, registre os sete assaltos ou marque o encerramento por tempo (ou uma ausência).</p>}
        <p className="bc-muted">Último placar salvo: {m.score_a} × {m.score_b}</p>
        <div className="bc-actions"><button type="button" disabled={busy} onClick={()=>void save(false)}>{busy?"Salvando…":"Salvar placar provisório"}</button><button type="button" className="bc-primary" disabled={busy||!canConfirm} onClick={()=>void save(true)}>Confirmar resultado</button></div>
      </fieldset>:<><h3>Histórico de assaltos</h3><div className="bc-table-wrap"><table className="bc-history"><thead><tr><th>Assalto</th><th className="bc-text-a">{names[m.a]}</th><th className="bc-text-b">{names[m.b]}</th><th>Ação</th><th>Tempo</th></tr></thead><tbody>{m.assaults.map((a,i)=><tr key={i}><td>{i+1}</td><td className={a.side==="a"?"bc-text-a":""}>{a.side==="a"?a.points??pts(a):0}</td><td className={a.side==="b"?"bc-text-b":""}>{a.side==="b"?a.points??pts(a):0}</td><td>{kinds[a.kind]}</td><td>{a.seconds==null?"—":`${a.seconds} s`}</td></tr>)}</tbody></table>{!m.assaults.length&&<p className="bc-muted">Nenhum assalto registrado.</p>}</div></>}
      {feedback&&<p role={feedback.error?"alert":"status"} className={feedback.error?"bc-error":"bc-success"}>{feedback.text}</p>}
      <div className="bc-video"><h3>Vídeo do combate</h3>{m.video?<a href={m.video} target="_blank" rel="noreferrer">Assistir no YouTube ↗</a>:<p className="bc-muted">Vídeo não disponível ainda.</p>}{admin&&<div className="bc-edit"><label>Link do YouTube<input type="url" disabled={busy} value={video} placeholder="https://www.youtube.com/watch?v=..." onChange={e=>setVideo(e.target.value)}/></label><label className="bc-check"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> A divulgação do vídeo está autorizada.</label><button type="button" disabled={busy||!!video&&!consent} onClick={()=>void saveVideo()}>Salvar link</button></div>}</div>
    </section>
    </EditDialog>
  );
}
function Manage({id,admin,data,act,busy,openMatch}:{id:number;admin:string;data:Competition;act:Act;busy:boolean;openMatch:(s:Selection)=>void}){
 const {state}=data; const [name,setName]=useState("");const [club,setClub]=useState("");const [authorized,setAuthorized]=useState(false);const [selected,setSelected]=useState<number[]>([]);const [participantFilter,setParticipantFilter]=useState("");
 const regs=useQuery({queryKey:["competition-registrations",id,admin],queryFn:({signal})=>getRegistrations(id,admin,signal),enabled:!state.rounds.length});
 const names=Object.fromEntries(state.participants.map(p=>[p.id,p.name]));const last=state.rounds.at(-1);
 const available=(regs.data??[]).filter(r=>!state.participants.some(p=>p.registration_id===r.id));
 const people=[...state.participants].filter(p=>`${p.name} ${p.club}`.toLocaleLowerCase("pt-BR").includes(participantFilter.trim().toLocaleLowerCase("pt-BR"))).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
 const run=(body:Record<string,unknown>)=>void act(body).catch(()=>{});
 const add=async(e:FormEvent)=>{e.preventDefault();try{await act({action:"add",name,club,publication_authorized:authorized});setName("");setClub("");}catch{/* mutation shows error */}};
 return <div className="bc-stack"><div className="bc-row"><h2>Operação da competição</h2><Link to={`/staff/tournaments/${id}`}>Editar informações e documentos →</Link></div><section className="bc-panel"><div className="bc-row"><h3>Participantes · {state.participants.length}</h3><span className="bc-chip">{state.rounds.length?"Lista iniciada":"Preparação"}</span></div>{!state.rounds.length&&<><p className="bc-muted">Importe inscrições confirmadas ou cadastre atletas avulsos cuja elegibilidade tenha sido verificada. Isso não cria inscrições nem confirma pagamentos.</p><label className="bc-check"><input type="checkbox" checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/> Confirmei elegibilidade, termos de divulgação e requisitos aplicáveis a menores.</label><details><summary>Importar inscrições confirmadas ({available.length})</summary>{regs.isError&&<p role="alert">Não foi possível recuperar as inscrições.</p>}{regs.isLoading&&<p>Carregando...</p>}<div className="bc-participant-scroll">{available.map(r=><label key={r.id} className="bc-check"><input type="checkbox" checked={selected.includes(r.id)} onChange={e=>setSelected(old=>e.target.checked?[...old,r.id]:old.filter(x=>x!==r.id))}/>{r.name} · {r.club||"Sem clube informado"}</label>)}</div><button disabled={busy||!authorized||!selected.length} onClick={()=>void act({action:"import",registration_ids:selected,publication_authorized:authorized}).then(()=>setSelected([])).catch(()=>{})}>Importar selecionados</button></details><form onSubmit={add} className="bc-fields"><label>Nome do participante<input required maxLength={200} value={name} onChange={e=>setName(e.target.value)}/></label><label>Escola ou clube<input required maxLength={200} value={club} onChange={e=>setClub(e.target.value)}/></label><button className="bc-primary" disabled={busy||!authorized||!name.trim()||!club.trim()}>+ Adicionar participante</button></form></>}<details className="bc-participant-list"><summary>Ver participantes ({state.participants.length})</summary><div className="bc-participant-filter"><input type="search" aria-label="Buscar participante ou escola" placeholder="Buscar participante ou escola…" value={participantFilter} onChange={e=>setParticipantFilter(e.target.value)}/></div><div className="bc-participant-scroll">{!people.length&&<p className="bc-muted">{state.participants.length?"Nenhum participante encontrado.":"Nenhum participante cadastrado."}</p>}{people.map(p=><div className="bc-person" key={p.id}><div><strong>{p.name}</strong><small>{p.club||"Sem escola informada"}</small></div><button disabled={busy||state.completed||!!state.finals.length||!!last&&!last.closed} onClick={()=>run({action:"active",participant_id:p.id,active:!p.active})}>{p.active?"Afastar":"Reativar"}</button></div>)}</div></details></section><section className="bc-panel"><h3>Rodadas e publicação</h3><p className="bc-muted">Classificatória: {state.rounds.length} de {state.round_count??"—"} rodadas. Final: quatro atletas, três rodadas e seis lutas.</p><div className="bc-actions"><button className="bc-primary" disabled={busy||state.completed||!!last&&!last.closed||!!state.round_count&&state.rounds.length>=state.round_count||state.participants.filter(p=>p.active).length<(state.rounds.length?2:4)} onClick={()=>run({action:"generate_round"})}>Gerar próxima rodada</button><button disabled={busy||!!state.finals.length||!state.round_count||state.rounds.length!==state.round_count||!state.rounds.every(r=>r.closed)} onClick={()=>run({action:"generate_finals"})}>Gerar fase final</button><button disabled={busy||!!state.qualification_ties.length||!!state.finals.length||!state.round_count||state.rounds.length!==state.round_count||!state.rounds.every(r=>r.closed)} onClick={()=>run({action:"generate_ties",phase:"rounds"})}>Gerar desempate classificatório</button><button disabled={busy||!!state.final_ties.length||!state.finals.length||!state.finals.every(r=>r.closed)} onClick={()=>run({action:"generate_ties",phase:"finals"})}>Gerar desempate final</button><button disabled={busy||state.completed||!state.finals.length||!state.finals.every(r=>r.closed)} onClick={()=>run({action:"publish_results"})}>Publicar classificação final</button></div>{(["rounds","qualification_ties","finals","final_ties"] as Phase[]).map(phase=>state[phase].map(r=><div className="bc-round-admin" key={`${phase}-${r.number}`}><div className="bc-row"><h4>{phaseLabel(phase)} · Rodada {r.number}</h4><span className="bc-chip">{r.closed?"Encerrada":r.published?"Publicada":"Rascunho"}</span></div>{r.bye&&<p>Folga: {names[r.bye]}</p>}<div className="bc-match-grid">{r.matches.map(m=><MatchCard key={m.id} match={m} names={names} onClick={()=>openMatch({phase,round:r.number,match:m.id})}/>)}</div><div className="bc-actions">{!r.published&&<button disabled={busy} onClick={()=>{if(window.confirm("Confirma a publicação dos nomes e confrontos autorizados?"))run({action:"publish_round",phase,round_number:r.number,publication_authorized:true});}}>Publicar rodada</button>}{!r.closed&&<button disabled={busy||!r.published||!r.matches.every(m=>m.confirmed)} onClick={()=>run({action:"close_round",phase,round_number:r.number})}>Encerrar rodada</button>}</div></div>))}</section></div>;
}
function CompetitionPanel({id,modality,admin,viewerKey,tab}:{id:number;modality:string;admin?:string;viewerKey:string;tab:Tab}){
 const client=useQueryClient();const [round,setRound]=useState<number|null>(null);const [detail,setDetail]=useState<Selection|null>(null);
 const key=["competition",id,modality,viewerKey,admin?"staff":"public"];
 const query=useQuery({queryKey:key,queryFn:({signal})=>getCompetition(id,modality,signal,admin),refetchInterval:admin?false:10000,refetchOnWindowFocus:!admin});
 const mutation=useMutation({onMutate:async()=>{await client.cancelQueries({queryKey:key,exact:true});},mutationFn:(body:Record<string,unknown>)=>{const current=client.getQueryData<Competition>(key);if(!admin||!current)throw new Error("Acesso não autorizado ou dados indisponíveis.");return mutateCompetition(id,modality,admin,{...body,revision:current.revision});},onSuccess:data=>{client.setQueryData(key,data);void client.invalidateQueries({queryKey:["competition",id,modality],predicate:q=>q.queryKey[3]!==viewerKey||q.queryKey[4]!=="staff"});}});
 if(query.isLoading)return <p role="status">Carregando competição...</p>;
 if(query.isError||!query.data)return <div role="alert" className="bc-panel"><p>{query.error instanceof Error?query.error.message:"Não foi possível carregar a competição."}</p><button onClick={()=>void query.refetch()}>Tentar novamente</button></div>;
 const data=query.data;const {state}=data;const names=Object.fromEntries(state.participants.map(p=>[p.id,p.name]));const phase:Phase=tab==="finals"?"finals":"rounds";const tiePhase:Phase=phase==="rounds"?"qualification_ties":"final_ties";const selected=state[phase].find(r=>r.number===round);const detailRound=detail?state[detail.phase].find(r=>r.number===detail.round):undefined;const detailMatch=detailRound?.matches.find(m=>m.id===detail?.match);
 // Admin preview uses staff data; guests only receive published rounds.
 const rows=phase==="rounds"?data.standings:data.final_standings;
 const filtered=selected?(data.round_standings[`${phase}-${selected.number}`]??[]):rows;
 return <>{mutation.isError&&!detail&&<p role="alert" className="bc-error">{mutation.error.message}</p>}{query.isFetching&&<small className="bc-muted" role="status">Atualizando...</small>}{tab==="manage"&&admin?<Manage id={id} admin={admin} data={data} act={mutation.mutateAsync} busy={mutation.isPending} openMatch={setDetail}/>:tab==="results"?<section className="bc-panel bc-results"><div className="bc-heading-group"><span className="bc-kicker">Pódio · Resultados oficiais</span><h2>Classificação final</h2></div>{state.completed?<><div className="bc-podium">{[1,0,2].map(i=>{const r=data.final_standings[i];return r?<div key={r.id} className={`bc-place place-${i+1}`}><span className="bc-podium-medal" aria-hidden="true">{i+1===1?"♛":i+1===2?"Ⅱ":"Ⅲ"}</span><span className="bc-place-label">{i+1}º lugar</span><strong>{r.name}</strong><small className="bc-podium-club">{r.club}</small><small className="bc-podium-points">{format(r.units)} pontos</small></div>:null;})}</div><Ranking rows={data.final_standings} title="Resultados oficiais"/></>:<p className="bc-empty">O pódio será disponibilizado após a conclusão e publicação dos resultados.</p>}</section>:<div className="bc-columns"><Ranking rows={filtered} title={selected?`Atletas da rodada ${selected.number}`:phase==="rounds"?"Classificação geral":"Classificação da final"}/><section className="bc-panel bc-confrontations"><div className="bc-row"><h2>{selected?`Rodada ${selected.number}`:phase==="rounds"?"Rodadas classificatórias":"Confrontos da final"}</h2>{selected&&<button onClick={()=>setRound(null)}>Voltar às rodadas</button>}</div>{selected?<><p className="bc-muted">Estatísticas desta rodada.</p>{selected.bye&&<p>Folga: {names[selected.bye]}</p>}<div className="bc-match-grid">{selected.matches.map(m=><MatchCard key={m.id} match={m} names={names} onClick={()=>setDetail({phase,round:selected.number,match:m.id})}/>)}</div></>:phase==="finals"?<div className="bc-final-grid">{state.finals.map(r=><div key={r.number} className="bc-final-round"><RoundCard round={r} onClick={()=>setRound(r.number)}/>{r.matches.map(m=><MatchCard key={m.id} match={m} names={names} onClick={()=>setDetail({phase,round:r.number,match:m.id})}/>)}</div>)}</div>:<div className="bc-round-grid">{state.rounds.map(r=><RoundCard key={r.number} round={r} onClick={()=>setRound(r.number)}/>)}</div>}{!!state[tiePhase].length&&<><h3>Combates de desempate</h3>{state[tiePhase].map(r=><div key={r.number}><p>Rodada extra {r.number}</p><div className="bc-match-grid">{r.matches.map(m=><MatchCard key={m.id} match={m} names={names} onClick={()=>setDetail({phase:tiePhase,round:r.number,match:m.id})}/>)}</div></div>)}</>}{!state[phase].length&&<p className="bc-empty">Nenhum confronto disponibilizado ainda.</p>}</section></div>}{detail&&detailRound&&detailMatch&&<MatchDetail key={detail.match} m={detailMatch} round={detailRound} phase={detail.phase} names={names} admin={tab==="manage"&&!!admin} act={mutation.mutateAsync} busy={mutation.isPending} close={()=>setDetail(null)} points={state.points}/>}</>;
}
const areas: {id:Tab;title:string;description:string;symbol:string}[] = [
 {id:"rounds",title:"Fase classificatória",description:"Classificação geral, rodadas e combates",symbol:"☷"},
 {id:"finals",title:"Fase final",description:"Confrontos dos atletas classificados",symbol:"⚔"},
 {id:"results",title:"Classificação final",description:"Pódio e resultados oficiais",symbol:"♛"},
 {id:"manage",title:"Gerenciar",description:"Participantes, pareamentos e resultados",symbol:"⚙"},
];

function DocumentImage({id,doc,account}:{id:number;doc:TournamentDocument;account?:string}){
 const [src,setSrc]=useState("");const [failed,setFailed]=useState(false);
 useEffect(()=>{const controller=new AbortController();let url="";setSrc("");setFailed(false);
  void getDocumentBlob(id,doc,controller.signal,account).then(blob=>{if(controller.signal.aborted)return;if(!blob.type.startsWith("image/"))throw new Error("Imagem inválida");url=URL.createObjectURL(blob);setSrc(url);}).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
  return()=>{controller.abort();if(url)URL.revokeObjectURL(url);};
 },[id,doc.id,doc.purpose,account]);
 return src?<img className="bc-cover" src={src} alt={doc.title}/>:<p className="bc-muted">{failed?"Não foi possível carregar a imagem.":"Carregando imagem…"}</p>;
}
function DocumentLink({id,doc,account}:{id:number;doc:TournamentDocument;account?:string}){
 const [status,setStatus]=useState<"ready"|"loading"|"error">("ready");
 async function open(){if(status==="loading")return;const tab=window.open("about:blank","_blank");if(!tab){setStatus("error");return;}tab.opener=null;setStatus("loading");let url="";
  try{const blob=await getDocumentBlob(id,doc,undefined,account);if(tab.closed)throw new Error("Aba fechada");url=URL.createObjectURL(blob);tab.location.replace(url);const timer=window.setInterval(()=>{if(tab.closed){window.clearInterval(timer);URL.revokeObjectURL(url);}},1000);setStatus("ready");}catch{if(url)URL.revokeObjectURL(url);tab.close();setStatus("error");}}
 return <div className="bc-doc-item"><button type="button" className="bc-doc-link" disabled={status==="loading"} onClick={()=>void open()}><span className="bc-doc-type">{doc.content_type==="application/pdf"?"PDF":"IMG"}</span><span><strong>{doc.title}</strong><small>{status==="loading"?"Abrindo…":doc.original_file_name}</small></span><span aria-hidden="true">↗</span></button>{status==="error"&&<small role="alert">Não foi possível abrir. Tente novamente.</small>}</div>;
}
function TournamentOverview({t,account,admin,viewerKey,onOpen}:{t:Overview;account?:string;admin?:string;viewerKey:string;onOpen:(tab:Tab)=>void}){
 const policy=useQuery({queryKey:["bc-policy-documents",t.id,viewerKey],queryFn:({signal})=>getPolicyDocuments(t.id,signal)});
 const additional=useQuery({queryKey:["bc-additional-documents",t.id,viewerKey],queryFn:({signal})=>getAdditionalDocuments(t.id,account!,signal),enabled:!!account});
 const results=useQueries({queries:t.modalities.map(m=>({queryKey:["competition",t.id,m.modality,viewerKey,"public"],queryFn:({signal}:{signal:AbortSignal})=>getCompetition(t.id,m.modality,signal),refetchInterval:10000}))});
 const docs=[...Object.values(policy.data??{}),...(additional.data??[])];
 const cover=docs.find(d=>d.title.trim().toLocaleLowerCase("pt-BR")==="capa do torneio"&&d.content_type.startsWith("image/"));
 const published=t.modalities.flatMap((m,i)=>{const data=results[i]?.data;return data?.state.completed?[{label:labels[m.modality]??m.modality,rows:data.final_standings.slice(0,3)}]:[];});
 return <div className="bc-home-grid"><div className="bc-stack"><section className="bc-panel bc-overview-info"><div className="bc-heading-group"><span className="bc-kicker">Informações gerais</span><h2>Sobre o torneio</h2></div>{cover&&<DocumentImage key={cover.id} id={t.id} doc={cover} account={account}/>}<p className="bc-description">{t.description||"Descrição ainda não disponível."}</p>{t.location&&<p className="bc-muted">Local: {t.location}</p>}<h3 className="bc-doc-heading">Documentos do torneio</h3>{docs.filter(d=>d!==cover).map(doc=><DocumentLink key={`${doc.purpose??"additional"}:${doc.id}`} id={t.id} doc={doc} account={account}/>)}{(policy.isLoading||!!account&&additional.isLoading)&&<p className="bc-muted" role="status">Carregando documentos…</p>}{(policy.isError||!!account&&additional.isError)&&<p role="alert" className="bc-error">Alguns documentos não puderam ser carregados.</p>}{!account&&<p className="bc-muted"><Link to="/account/sign-in">Entre na sua conta</Link> para consultar a capa, o cronograma e os documentos adicionais.</p>}{!!account&&!docs.length&&!policy.isLoading&&!additional.isLoading&&!policy.isError&&!additional.isError&&<p className="bc-muted">Nenhum documento publicado.</p>}</section><section className="bc-panel bc-home-results"><div className="bc-heading-group"><span className="bc-kicker">Hall dos campeões</span><h2>Pódios por modalidade</h2></div>{published.map(p=><div className="bc-home-podium" key={p.label}><h3>{p.label}</h3><ol>{p.rows.map((r,i)=><li key={r.id}><span className={`bc-medal bc-medal-${i+1}`}>{i+1}º</span><span><strong>{r.name}</strong><small>{r.club}</small></span><b>{format(r.units)}</b></li>)}</ol></div>)}{!published.length&&<p className="bc-muted">{results.some(q=>q.isLoading)?"Carregando resultados…":results.some(q=>q.isError)?"Não foi possível consultar todos os resultados.":"Os três primeiros colocados de cada modalidade serão exibidos após a publicação oficial."}</p>}</section></div><aside className="bc-stack bc-home-actions"><h2>Competições</h2>{areas.filter(a=>a.id!=="manage"||!!admin).map(a=><button key={a.id} type="button" className={`bc-area bc-area-${a.id} ${a.id==="manage"?"bc-area-admin":""}`} onClick={()=>onOpen(a.id)}><span className="bc-area-symbol" aria-hidden="true">{a.symbol}</span><span><strong>{a.title}</strong><small>{a.description}</small></span><span aria-hidden="true">→</span></button>)}</aside></div>;
}
export function BracketCompetition({id,admin,account,viewerKey}:{id:number;admin?:string;account?:string;viewerKey:string}){
 const [params,setParams]=useSearchParams();const overview=useQuery({queryKey:["competition-overview",id,viewerKey],queryFn:({signal})=>getOverview(id,signal)});
 const requested=params.get("view");const tab=areas.find(a=>a.id===requested&& (a.id!=="manage"||!!admin))?.id;
 const choose=(view?:Tab,modality?:string)=>{const next=new URLSearchParams(params);if(view)next.set("view",view);else next.delete("view");if(modality)next.set("modality",modality);setParams(next);};
 if(overview.isLoading)return <main className="bc-page"><p role="status">Carregando torneio...</p></main>;
 if(!overview.data||overview.isError)return <main className="bc-page"><p role="alert">Torneio indisponível.</p><Link to="/chaves">Voltar aos torneios</Link></main>;
 const t=overview.data;const selected=params.get("modality");const current=t.modalities.find(m=>m.modality===selected)?.modality??t.modalities[0]?.modality;
 return <main className="bc-page"><Link className="bc-back-link" to="/chaves">← Voltar aos torneios</Link><header className={`bc-hero ${tab?"bc-hero-compact":""}`}><div className="bc-hero-copy"><small>KARLBRÜDER / COMPETIÇÃO</small><h1>{t.name}</h1>{t.location&&<p>{t.location}</p>}{!tab&&<div className="bc-hero-tags">{t.modalities.map(m=><span key={m.modality}>{labels[m.modality]??m.modality}</span>)}</div>}</div><div className="bc-hero-emblem" aria-hidden="true">⚔</div></header>{!tab?<TournamentOverview t={t} admin={admin} account={account} viewerKey={viewerKey} onOpen={view=>choose(view,current)}/>:<><div className="bc-row bc-section-heading"><div className="bc-heading-group"><span className="bc-kicker">Competição</span><h2>{areas.find(a=>a.id===tab)?.title}</h2></div><button type="button" onClick={()=>choose(undefined,current)}>← Visão geral do torneio</button></div>{!current?<section className="bc-panel"><p>As modalidades ainda não foram configuradas.</p>{admin&&<Link to={`/staff/tournaments/${id}`}>Configurar torneio</Link>}</section>:<><div className="bc-modality"><label><span>Modalidade</span><select value={current} onChange={e=>choose(tab,e.target.value)}>{t.modalities.map(m=><option value={m.modality} key={m.modality}>{labels[m.modality]??m.modality}</option>)}</select></label>{tab==="manage"&&admin&&<span className="bc-chip">Modo administrador</span>}</div><CompetitionPanel key={`${id}-${current}-${tab}-${viewerKey}`} id={id} modality={current} admin={tab==="manage"?admin:undefined} viewerKey={viewerKey} tab={tab}/></>}</>}</main>;
}
