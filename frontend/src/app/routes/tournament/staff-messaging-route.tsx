import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { MessageComposer } from "@/features/messaging/components/message-composer";
import { getTournamentMessageRecipients } from "@/features/tournament/api/messaging-recipients";
import { useLanguage } from "@/hooks/use-language";

export function StaffMessagingRoute() {
  const { tournamentId = "" } = useParams();
  const { session } = useAuthSession();
  const { language } = useLanguage();
  const userId = session!.user.id;
  const en = language === "en";
  const query = useQuery({ queryKey: ["tournament-message-recipients", userId, tournamentId],
    queryFn: () => getTournamentMessageRecipients(userId, tournamentId) });
  return <section><Link to={`/staff/tournaments/${encodeURIComponent(tournamentId)}`}>← {en ? "Tournament" : "Torneio"}</Link>
    <h1>{en ? "Tournament messaging" : "Comunicação do torneio"}</h1>
    {query.isPending && <p role="status">{en ? "Loading recipients..." : "Carregando destinatários..."}</p>}
    {query.isError && <p role="alert">{en ? "Could not load recipients." : "Não foi possível carregar os destinatários."} <button onClick={() => void query.refetch()}>{en ? "Try again" : "Tentar novamente"}</button></p>}
    {query.data && <MessageComposer userId={userId} senderEmail={session!.user.email ?? ""} language={language} recipients={query.data} />}
  </section>;
}
