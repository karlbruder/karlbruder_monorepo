import { apiFetch } from "@/lib/api-client";
import { captureSessionScope } from "@/lib/session-scope";
export type Modality = {modality:string;match_time_limit_seconds?:number;points:{limbs:number;torso:number;head:number}};
export type Overview = {id:number;name:string;description:string|null;location:string|null;starts_at:string;modalities:Modality[]};
export type TournamentDocument = {id:number;document_id:number;title:string;original_file_name:string;content_type:string;purpose?:"rules"|"cancellation_policy"};
export type Participant = {id:string;name:string;club:string;active:boolean;experience?:number|null;experience_known?:boolean;registration_id?:number|string|null};
export type Standing = Participant & {for:number;against:number;wins:number;losses:number;draws:number;balance:number;units:number;first_bloods:number;byes:number;fights:number};
export type Assault = {side:"a"|"b"|"none";kind:"limbs"|"torso"|"head"|"control"|"none"|"inconclusive";seconds:number|null;points?:number;number?:number};
export type CompetitionArena = {number:number;school?:string;judge_name?:string};
export type Match = {id:string;a:string;b:string;assaults:Assault[];score_a:number;score_b:number;confirmed:boolean;video:string;outcome:string;yellow_a:number;yellow_b:number;red_a:number;red_b:number;time_expired?:boolean;arena_number?:number;arena_conflicts?:number;arena_school_unknown?:boolean};
export type PairingAudit = { algorithm:string; networkx_version:string; seed:string; method:string; strict_future:boolean; rematches:number; authorized_by:string|null; objective:number[]; generated:{pairs:[string,string][];bye:string|null}; edits?:unknown[] };
export type Round = {number:number;matches:Match[];bye:string|null;closed:boolean;published:boolean;pairing?:PairingAudit;arenas?:CompetitionArena[]};
export type Phase = "rounds"|"finals"|"qualification_ties"|"final_ties";
export type Competition = {revision:number;available_arenas?:CompetitionArena[];modalities:Modality[];state:{points:Modality["points"];participants:Participant[];rounds:Round[];finals:Round[];qualification_ties:Round[];final_ties:Round[];round_count:number|null;configured_round_count?:number|null;qualification_early_finish?:{completed_rounds:number;planned_rounds:number}|null;completed:boolean;published:boolean};standings:Standing[];final_standings:Standing[];round_standings:Record<string,Standing[]>};
export type Registration = {id:number;name:string;club:string;pass_id:number;pass_name:string;registration_status:string;source_tournament_id:number;source_tournament_name:string};
export class CompetitionRequestError extends Error {
 readonly code?:string;
 constructor(message:string, code?:string){super(message);this.name="CompetitionRequestError";this.code=code;}
}
export const isPairingAuthorizationRequired=(error:unknown):boolean=>error instanceof CompetitionRequestError&&error.code==="PAIRING_AUTHORIZATION_REQUIRED";
async function request<T>(path:string,signal?:AbortSignal,account?:string,body?:object):Promise<T>{
 const res=await apiFetch(path,{signal,...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})},{authentication:account?"required":"optional",expectedAccountId:account});
 if(!res.ok){const data=await res.json().catch(()=>null);const detail=data?.detail;const message=typeof detail==="string"?detail:typeof detail?.message==="string"?detail.message:Array.isArray(detail)?detail.map((item:{loc?:unknown[];msg?:string})=>`${item.loc?.slice(1).join(".")??"Campo"}: ${item.msg??"valor inválido"}`).join("; "):`Não foi possível concluir a operação (${res.status}).`;throw new CompetitionRequestError(message,typeof detail?.code==="string"?detail.code:undefined);}
 return res.json() as Promise<T>;
}
export const getOverview=(id:number,signal?:AbortSignal)=>request<Overview>(`/tournaments/${id}/competition`,signal);
const path=(id:number,modality:string,staff=false)=>`${staff?"/staff":""}/tournaments/${id}/competition/${encodeURIComponent(modality)}`;
export const getCompetition=(id:number,modality:string,signal?:AbortSignal,account?:string)=>request<Competition>(path(id,modality,!!account),signal,account);
export const getRegistrations=(id:number,account:string,signal?:AbortSignal)=>request<Registration[]>(`/staff/tournaments/${id}/competition-registrations`,signal,account);
export const mutateCompetition=(id:number,modality:string,account:string,body:object)=>request<Competition>(`${path(id,modality,true)}/actions`,undefined,account,body);

// Reutiliza os endpoints e as permissões de documentos já existentes.
export const getPolicyDocuments=(id:number,signal?:AbortSignal)=>request<Record<string,TournamentDocument>>(`/tournaments/${id}/policy-documents`,signal);
export const getAdditionalDocuments=(id:number,account:string,signal?:AbortSignal)=>request<TournamentDocument[]>(`/tournaments/${id}/documents`,signal,account);
export async function getDocumentBlob(id:number,doc:TournamentDocument,signal?:AbortSignal,account?:string):Promise<Blob>{
 const scope=captureSessionScope();
 if(!doc.purpose&&!account)throw new Error("Entre na sua conta para consultar este documento.");
 const downloadSignal=signal?AbortSignal.any([signal,scope.signal]):scope.signal;
 const collection=doc.purpose?`policy-documents/${doc.purpose}`:"documents";
 const result=await request<{download_url:string}>(`/tournaments/${id}/${collection}/${doc.id}/download-url`,downloadSignal,account);
 scope.throwIfChanged();
 const url=new URL(result.download_url);
 if(!["https:","http:"].includes(url.protocol))throw new Error("Endereço de documento inválido.");
 const response=await fetch(url.href,{credentials:"omit",signal:downloadSignal});
 if(!response.ok)throw new Error("Não foi possível abrir o documento.");
 const blob=await response.blob();
 scope.throwIfChanged();
 if(!blob.size||!["application/pdf","image/png","image/jpeg"].includes(blob.type))throw new Error("Arquivo inválido.");
 return blob;
}

export const getCompetitionCover=(id:number,signal?:AbortSignal)=>request<{url:string|null}>(`/tournaments/${id}/competition-cover`,signal);
