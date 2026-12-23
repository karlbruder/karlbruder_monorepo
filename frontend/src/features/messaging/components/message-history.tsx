import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useLanguage } from "@/hooks/use-language";
import { getMessages } from "@/features/messaging/api/messages";
import { MessageRendered } from "@/features/messaging/components/message-rendered";

export function MessageHistory({ userId }: { userId: string }) {
  const { t } = useTranslation("messaging");
  const { locale } = useLanguage();
  const [expandedMessages, setExpandedMessages] = useState<number[]>([]);
  const history = useQuery({ queryKey: ["messages", userId], queryFn: ({ signal }) => getMessages(userId, signal) });
  const outcome = (value: string) => value === "accepted" ? (t("outcomeAccepted")) : value === "failed" ? (t("outcomeFailed")) : (t("outcomeUnresolved"));

  return (
    <section className="review-card message-history"><h2>{t("messageHistory")}</h2>
      <p>{t("messageHistoryDescription")}</p>
      {history.isPending && <p role="status">{t("loadingHistory")}</p>}
      {history.isError && <p role="alert">{t("historyLoadFailed")} <button onClick={() => void history.refetch()}>{t("retry")}</button></p>}
      {history.data?.length === 0 && <p>{t("emptyHistory")}</p>}
      {history.data?.map(message => <details key={message.id} onToggle={event => {
        const open = event.currentTarget.open;
        setExpandedMessages(current => open ? current.includes(message.id) ? current : [...current, message.id]
          : current.filter(id => id !== message.id));
      }}><summary>{message.subject} — {new Date(message.created_at).toLocaleString(locale)}</summary><p>{t("sender")}: {message.sender}</p><p>{t("authorId")}: {message.author_id}</p>{expandedMessages.includes(message.id) && <MessageRendered userId={userId} html={message.html} files={message.files} showDownloads />}<ul>{message.recipients.map(row => <li key={row.user_id}>{row.name} — {row.destination ?? (t("emailUnavailable"))} — {outcome(row.outcome)}</li>)}</ul></details>)}
    </section>
  );
}
