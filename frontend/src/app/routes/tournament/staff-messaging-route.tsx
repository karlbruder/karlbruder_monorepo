import { lazy, Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { getDefaultSender } from "@/features/messaging/api/messages";
import { getTournamentMessageRecipients } from "@/features/tournament/api/messaging-recipients";
import { useLanguage } from "@/hooks/use-language";
import { useTranslation } from "react-i18next";

const MessageComposer = lazy(async () => {
  const { MessageComposer } = await import("@/features/messaging/components/message-composer");
  return { default: MessageComposer };
});

export function StaffMessagingRoute() {
  const { tournamentId = "" } = useParams();
  const { session } = useAuthSession();
  const { language } = useLanguage();
  const { t } = useTranslation("messaging", { lng: language });
  const userId = session!.user.id;
  const query = useQuery({ queryKey: ["tournament-message-recipients", userId, tournamentId],
    queryFn: () => getTournamentMessageRecipients(userId, tournamentId) });
  const sender = useQuery({ queryKey: ["messaging-default-sender", userId], queryFn: () => getDefaultSender(userId) });
  const invalidSender = sender.error instanceof Error && sender.error.message === "http-422";
  return <section><Link to={`/staff/tournaments/${encodeURIComponent(tournamentId)}`}>← {t("tournament")}</Link>
    <h1>{t("tournamentMessaging")}</h1>
    {(query.isPending || sender.isPending) && !query.isError && !sender.isError && <p role="status">{t("loadingRecipients")}</p>}
    {query.isError && <p role="alert">{t("recipientsLoadFailed")} <button onClick={() => void query.refetch()}>{t("retry")}</button></p>}
    {sender.isError && <p role="alert">{invalidSender
      ? t("invalidDefaultSender")
      : t("defaultSenderLoadFailed")} <button onClick={() => void sender.refetch()}>{t("retry")}</button></p>}
    {query.data && (sender.data || invalidSender) && <Suspense fallback={<p role="status">{t("loadingComposer")}</p>}>
      <MessageComposer key={`${userId}:${tournamentId}`} userId={userId} senderEmail={sender.data?.sender ?? ""} language={language} recipients={query.data} />
    </Suspense>}
  </section>;
}
