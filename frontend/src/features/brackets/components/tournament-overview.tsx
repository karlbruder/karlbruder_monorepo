import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useQuery, useQueries } from "@tanstack/react-query";
import { getCompetition, getPolicyDocuments, getAdditionalDocuments, getDocumentBlob, type Overview, type TournamentDocument } from "@/features/brackets/api/competition";
import { TournamentCover } from "@/features/brackets/components/tournament-cover";
import { competitionAreas, modalityLabels, type Tab } from "@/features/brackets/utils/competition-view";
import { routes } from "@/app/routes";

const PUBLIC_COMPETITION_REFRESH_INTERVAL_MS = 10_000;

function DocumentLink({id,doc,account}:{id:number;doc:TournamentDocument;account?:string}){
 const { t: tr } = useTranslation("competition");
 const [status,setStatus]=useState<"ready"|"loading"|"error">("ready");
 async function open(){if(status==="loading")return;const tab=window.open("about:blank","_blank");if(!tab){setStatus("error");return;}tab.opener=null;setStatus("loading");let url="";
  try{const blob=await getDocumentBlob(id,doc,undefined,account);if(tab.closed)throw new Error("tabClosed");url=URL.createObjectURL(blob);tab.location.replace(url);const timer=window.setInterval(()=>{if(tab.closed){window.clearInterval(timer);URL.revokeObjectURL(url);}},1000);setStatus("ready");}catch{if(url)URL.revokeObjectURL(url);tab.close();setStatus("error");}}
 return <div className="bc-doc-item"><button type="button" className="bc-doc-link" disabled={status==="loading"} onClick={()=>void open()}><span className="bc-doc-type">{doc.content_type==="application/pdf"?"PDF":"IMG"}</span><span><strong>{doc.purpose==="rules"?tr("technicalRules"):doc.title}</strong><small>{status==="loading"?tr("opening"):doc.original_file_name}</small></span><span aria-hidden="true">↗</span></button>{status==="error"&&<small role="alert">{tr("couldNotOpenPleaseTryAgain")}</small>}</div>;
}
export function TournamentOverview({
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
 const published=t.modalities.flatMap((m,i)=>{const data=results[i]?.data;return data?.state.completed?[{label:(modalityLabels[m.modality] ? tr(modalityLabels[m.modality]) : m.modality),rows:data.final_standings.slice(0,3)}]:[];});
 return <div className="bc-home-grid"><div className="bc-stack"><section className="bc-panel bc-overview-info"><div className="bc-heading-group"><span className="bc-kicker">{tr("generalInformation")}</span><h2>{tr("aboutTheTournament")}</h2></div><TournamentCover id={t.id} name={t.name} startsAt={t.starts_at} viewerKey={viewerKey} overview/><p className="bc-description">{t.description||tr("descriptionNotYetAvailable")}</p>{t.location&&<p className="bc-muted">{tr("location")}: {t.location}</p>}<h3 className="bc-doc-heading">{tr("tournamentDocuments")}</h3>{docs.map(doc=><DocumentLink key={`${doc.purpose??"additional"}:${doc.id}`} id={t.id} doc={doc} account={account}/>)}{(policy.isLoading||!!account&&additional.isLoading)&&<p className="bc-muted" role="status">{tr("loadingDocuments")}</p>}{(policy.isError||!!account&&additional.isError)&&<p role="alert" className="bc-error">{tr("someDocumentsCouldNotBeLoaded")}</p>}{!account&&<p className="bc-muted"><Link to={routes.signIn}>{tr("signIn")}</Link> {tr("signInForScheduleAndDocuments")}</p>}{!!account&&!docs.length&&!policy.isLoading&&!additional.isLoading&&!policy.isError&&!additional.isError&&<p className="bc-muted">{tr("noDocumentsPublished")}</p>}</section><section className="bc-panel bc-home-results"><div className="bc-heading-group"><span className="bc-kicker">{tr("hallOfChampions")}</span><h2>{tr("podiumsByDiscipline")}</h2></div>{published.map(p=><div className="bc-home-podium" key={p.label}><h3>{p.label}</h3><ol>{p.rows.map((r,i)=><li key={r.id}><span className={`bc-medal bc-medal-${i+1}`}>{i+1}º</span><span><strong>{r.name}</strong><small>{r.club}</small></span></li>)}</ol></div>)}{!published.length&&<p className="bc-muted">{results.some(q=>q.isLoading)?tr("loadingResults"):results.some(q=>q.isError)?tr("couldNotLoadAllResults"):tr("podiumPublicationNotice")}</p>}</section></div><aside className="bc-stack bc-home-actions"><h2>{tr("competitions")}</h2>{competitionAreas.filter(a=>a.id!=="manage"||canManage).map(a=><button key={a.id} type="button" className={`bc-area bc-area-${a.id} ${a.id==="manage"?"bc-area-admin":""}`} onClick={()=>onOpen(a.id)}><span className="bc-area-symbol" aria-hidden="true">{a.symbol}</span><span><strong>{tr(a.title)}</strong><small>{tr(a.description)}</small></span><span aria-hidden="true">→</span></button>)}</aside></div>;
}
