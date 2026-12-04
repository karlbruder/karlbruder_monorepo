import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EditDialog } from "@/components/edit-dialog";
import { captureSessionScope } from "@/lib/session-scope";
import { confirmMessage, getMessages, previewMessage } from "@/features/messaging/api/messages";
import type { MessageRecord, MessageReview, Recipient } from "@/features/messaging/api/messages";
import { MessageEditor } from "@/features/messaging/components/message-editor";
import { readMessageEditor } from "@/features/messaging/utils/read-message-editor";
import "@/features/messaging/components/message-composer.css";

type Props = { userId: string; language: "pt" | "en"; recipients: Recipient[] };

export function MessageComposer({ userId, language, recipients }: Props) {
  const en = language === "en";
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [review, setReview] = useState<MessageReview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<MessageRecord | null>(null);
  const editor = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  const client = useQueryClient();
  const history = useQuery({ queryKey: ["messages", userId], queryFn: ({ signal }) => getMessages(userId, signal) });
  const selectedRows = recipients.filter(row => selected.includes(row.user_id));
  const matching = recipients.filter(row => `${row.name} ${row.email ?? ""}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  async function prepare() {
    if (inFlight.current || !editor.current) return;
    inFlight.current = true; setPending(true); setError("");
    const scope = captureSessionScope();
    try {
      const result = await previewMessage(userId, subject, readMessageEditor(editor.current), selectedRows);
      if (scope.isCurrent()) setReview(result);
    } catch {
      if (scope.isCurrent()) setError(en ? "Could not prepare the review. Enter a subject, message, and at least one recipient." : "Não foi possível preparar a revisão. Informe assunto, mensagem e pelo menos um destinatário.");
    } finally { inFlight.current = false; setPending(false); }
  }
  async function send() {
    if (!review || inFlight.current) return;
    inFlight.current = true; setPending(true); setError("");
    const scope = captureSessionScope();
    try {
      const result = await confirmMessage(userId, review.token);
      if (!scope.isCurrent()) return;
      setReview(null); setSent(result); setSelected([]); setSubject("");
      if (editor.current) editor.current.textContent = "";
      await client.invalidateQueries({ queryKey: ["messages", userId] });
    } catch (caught) {
      if (!scope.isCurrent()) return;
      if (caught instanceof Error && caught.message === "http-409") {
        setReview(null);
        setError(en ? "The review expired or changed. Review the message again." : "A revisão expirou ou mudou. Revise a mensagem novamente.");
      } else {
        setError(en ? "Could not confirm the result. Retry this same review or check message history." : "Não foi possível confirmar o resultado. Tente novamente com esta revisão ou consulte o histórico.");
      }
    } finally { inFlight.current = false; setPending(false); }
  }
  const outcome = (value: string) => value === "accepted" ? (en ? "Accepted for sending" : "Aceito para envio") : value === "failed" ? (en ? "Sending failed" : "Falha no envio") : (en ? "Unresolved" : "Não concluído");
  return <>
    <section className="review-card message-composer">
      <h2>{en ? "Compose email" : "Escrever e-mail"}</h2>
      <h3>{en ? "Recipients" : "Destinatários"}</h3>
      <p>{en ? "No one is selected initially. Select people from this tournament." : "Ninguém é selecionado inicialmente. Escolha as pessoas deste torneio."}</p>
      <button type="button" onClick={() => setSelected(recipients.map(row => row.user_id))}>{en ? "Select all" : "Selecionar todos"}</button>{" "}
      <button type="button" onClick={() => setSelected([])} disabled={!selected.length}>{en ? "Clear selection" : "Limpar seleção"}</button>
      <p>{en ? `${selected.length} selected` : `${selected.length} selecionado(s)`}</p>
      {selectedRows.length > 0 && <ul className="message-selected" aria-label={en ? "Selected recipients" : "Destinatários selecionados"}>{selectedRows.map(row => <li key={row.user_id}>{row.name} — {row.email ?? (en ? "Email unavailable" : "E-mail indisponível")} <button type="button" aria-label={`${en ? "Remove" : "Remover"} ${row.name}`} onClick={() => setSelected(current => current.filter(id => id !== row.user_id))}>×</button></li>)}</ul>}
      <label className="message-field">{en ? "Find a recipient" : "Buscar destinatário"}<input value={search} onChange={event => setSearch(event.target.value)} /></label>
      <div className="message-recipient-list">{matching.length === 0 && <p>{en ? "No recipients found." : "Nenhum destinatário encontrado."}</p>}{matching.map(row => <label key={row.user_id}><input type="checkbox" checked={selected.includes(row.user_id)} onChange={event => setSelected(current => event.target.checked ? [...current, row.user_id] : current.filter(id => id !== row.user_id))} /> <span>{row.name} — {row.email ?? (en ? "Email unavailable" : "E-mail indisponível")}</span></label>)}</div>
      <label className="message-field">{en ? "Subject" : "Assunto"}<input maxLength={200} value={subject} onChange={event => setSubject(event.target.value)} /></label>
      <span className="message-field-label">{en ? "Message" : "Mensagem"}</span>
      <MessageEditor ref={editor} en={en} />
      {error && !review && <p role="alert">{error}</p>}
      <button className="staff-primary-button" type="button" disabled={pending || !selected.length || !subject.trim()} onClick={() => void prepare()}>{en ? "Review email" : "Revisar e-mail"}</button>
    </section>
    {sent && <p role="status">{en ? "Message processed. Check each recipient's outcome below." : "Mensagem processada. Confira abaixo o resultado de cada destinatário."}</p>}
    <section className="review-card message-history"><h2>{en ? "Message history" : "Histórico de mensagens"}</h2>
      <p>{en ? "History includes staff messages from across the application." : "O histórico reúne as mensagens da equipe em toda a aplicação."}</p>
      {history.isPending && <p role="status">{en ? "Loading history..." : "Carregando histórico..."}</p>}
      {history.isError && <p role="alert">{en ? "Could not load history." : "Não foi possível carregar o histórico."} <button onClick={() => void history.refetch()}>{en ? "Try again" : "Tentar novamente"}</button></p>}
      {history.data?.length === 0 && <p>{en ? "No messages yet." : "Nenhuma mensagem enviada."}</p>}
      {history.data?.map(message => <details key={message.id}><summary>{message.subject} — {new Date(message.created_at).toLocaleString(en ? "en-US" : "pt-BR")}</summary><p>{en ? "Sender" : "Remetente"}: {message.sender}</p><p>{en ? "Author ID" : "ID do autor"}: {message.author_id}</p><div className="message-rendered" dangerouslySetInnerHTML={{ __html: message.html }} /><ul>{message.recipients.map(row => <li key={row.user_id}>{row.name} — {row.destination ?? (en ? "Email unavailable" : "E-mail indisponível")} — {outcome(row.outcome)}</li>)}</ul></details>)}
    </section>
    {review && <EditDialog title={en ? "Review email" : "Revisar e-mail"} closeLabel={en ? "Close" : "Fechar"} busy={pending} onClose={() => { setReview(null); setError(""); }}>
      <p><strong>{en ? "Sender" : "Remetente"}:</strong> {review.sender}</p><p><strong>{en ? "Subject" : "Assunto"}:</strong> {review.subject}</p>
      <div className="message-rendered" dangerouslySetInnerHTML={{ __html: review.html }} />
      <h3>{en ? `Recipients (${review.count})` : `Destinatários (${review.count})`}</h3>
      <ul>{review.recipients.map(row => <li key={row.user_id}>{row.name} — {row.email ?? (en ? "Email unavailable" : "E-mail indisponível")}</li>)}</ul>
      {error && <p role="alert">{error}</p>}
      <div className="edit-dialog-actions"><button type="button" className="staff-primary-button" disabled={pending} onClick={() => void send()}>{pending ? (en ? "Sending..." : "Enviando...") : (en ? "Confirm and send" : "Confirmar e enviar")}</button><button type="button" disabled={pending} onClick={() => { setReview(null); setError(""); }}>{en ? "Back to edit" : "Voltar para editar"}</button></div>
    </EditDialog>}
  </>;
}
