import { lazy, Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { getDefaultSender } from "@/features/messaging/api/messages";
import { getTournamentMessageRecipients } from "@/features/tournament/api/messaging-recipients";
import { useLanguage } from "@/hooks/use-language";

const MessageComposer = lazy(async () => {
  const { MessageComposer } = await import("@/features/messaging/components/message-composer");
  return { default: MessageComposer };
});

export function StaffMessagingRoute() {
  const { tournamentId = "" } = useParams();
  const { session } = useAuthSession();
  const { language } = useLanguage();
  const userId = session!.user.id;
  const en = language === "en";
  const query = useQuery({ queryKey: ["tournament-message-recipients", userId, tournamentId],
    queryFn: () => getTournamentMessageRecipients(userId, tournamentId) });
  const sender = useQuery({ queryKey: ["messaging-default-sender", userId], queryFn: () => getDefaultSender(userId) });
  const invalidSender = sender.error instanceof Error && sender.error.message === "http-422";
  return <section><Link to={`/staff/tournaments/${encodeURIComponent(tournamentId)}`}>← {en ? "Tournament" : "Torneio"}</Link>
    <h1>{en ? "Tournament messaging" : "Comunicação do torneio"}</h1>
    {(query.isPending || sender.isPending) && !query.isError && !sender.isError && <p role="status">{en ? "Loading recipients..." : "Carregando destinatários..."}</p>}
    {query.isError && <p role="alert">{en ? "Could not load recipients." : "Não foi possível carregar os destinatários."} <button onClick={() => void query.refetch()}>{en ? "Try again" : "Tentar novamente"}</button></p>}
    {sender.isError && <p role="alert">{invalidSender
      ? (en ? "The configured default sender cannot be used. Enter an eligible sender or contact an administrator." : "O remetente padrão configurado não pode ser usado. Informe um remetente permitido ou entre em contato com a administração.")
      : (en ? "Could not load the default sender." : "Não foi possível carregar o remetente padrão.")} <button onClick={() => void sender.refetch()}>{en ? "Try again" : "Tentar novamente"}</button></p>}
    {query.data && (sender.data || invalidSender) && <Suspense fallback={<p role="status">{en ? "Loading composer..." : "Carregando editor..."}</p>}>
      <MessageComposer key={`${userId}:${tournamentId}`} userId={userId} senderEmail={sender.data?.sender ?? ""} language={language} recipients={query.data} />
    </Suspense>}
  </section>;
}
