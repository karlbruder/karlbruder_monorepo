import { TournamentPageHeader } from "@/features/tournament/components/tournament-page-header";
import { lazy, Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { getDefaultSender } from "@/features/messaging/api/messages";
import { getTournamentMessageRecipients } from "@/features/tournament/staff/api/messaging-recipients";
import { useTranslation } from "react-i18next";
import { routes } from "@/routes";
import "@/app/routes/staff/staff-tournament-messaging.css";

const MessageComposer = lazy(async () => {
  const { MessageComposer } = await import("@/features/messaging/components/message-composer");
  return { default: MessageComposer };
});

export function StaffMessagingRoute() {
  const { tournamentId = "" } = useParams();
  const { session } = useAuthSession();
  const { t } = useTranslation("messaging");
  const userId = session!.user.id;
  const query = useQuery({ queryKey: ["tournament-message-recipients", userId, tournamentId],
    queryFn: () => getTournamentMessageRecipients(userId, tournamentId) });
  const sender = useQuery({ queryKey: ["messaging-default-sender", userId], queryFn: () => getDefaultSender(userId) });
  const invalidSender = sender.error instanceof Error && sender.error.message === "http-422";
  return <section className="staff-tournament-messaging"><Link to={routes.staffTournamentHref(tournamentId)}>← {t("tournament")}</Link>
    <TournamentPageHeader eyebrow={t("tournament")} title={t("tournamentMessaging")} />
    {(query.isPending || sender.isPending) && !query.isError && !sender.isError && <p role="status">{t("loadingRecipients")}</p>}
    {query.isError && <p role="alert">{t("recipientsLoadFailed")} <button onClick={() => void query.refetch()}>{t("retry")}</button></p>}
    {sender.isError && <p role="alert">{invalidSender
      ? t("invalidDefaultSender")
      : t("defaultSenderLoadFailed")} <button onClick={() => void sender.refetch()}>{t("retry")}</button></p>}
    {query.data && (sender.data || invalidSender) && <Suspense fallback={<p role="status">{t("loadingComposer")}</p>}>
      <MessageComposer key={`${userId}:${tournamentId}`} userId={userId} senderEmail={sender.data?.sender ?? ""} recipients={query.data} />
    </Suspense>}
  </section>;
}
