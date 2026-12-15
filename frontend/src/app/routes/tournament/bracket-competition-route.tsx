import { useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { ApplicationFooter } from "@/components/application-footer";
import { BracketCompetition } from "@/features/brackets/components/bracket-competition";

export default function BracketCompetitionRoute(){
 const {tournamentId}=useParams();
 const {session,authReady}=useAuthSession();
 const id=Number(tournamentId);
 const viewerKey=`${session?.user.id??"guest"}:${session?.user.app_metadata?.karlbruder_role??"guest"}`;
 const admin=authReady&&session?.user.app_metadata?.karlbruder_role==="admin"?session.user.id:undefined;
 return <div className="application-page">{!authReady?<p role="status">Carregando...</p>:Number.isSafeInteger(id)&&id>0?<BracketCompetition key={`${id}:${viewerKey}`} id={id} admin={admin} account={session?.user.id} viewerKey={viewerKey}/>:<p role="alert">Torneio inválido.</p>}<ApplicationFooter/></div>;
}
