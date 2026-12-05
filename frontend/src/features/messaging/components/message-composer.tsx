import { useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EditDialog } from "@/components/edit-dialog";
import { captureSessionScope } from "@/lib/session-scope";
import { confirmMessage, getMessages, previewMessage } from "@/features/messaging/api/messages";
import type { MessageRecord, MessageReview, Recipient } from "@/features/messaging/api/messages";
import { MessageEditor } from "@/features/messaging/components/message-editor";
import { readMessageEditor } from "@/features/messaging/utils/read-message-editor";
import "@/features/messaging/components/message-composer.css";

type Props = { userId: string; senderEmail: string | null; language: "pt" | "en"; recipients: Recipient[] };

export function MessageComposer({ userId, senderEmail, language, recipients }: Props) {
  const en = language === "en";
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [sender, setSender] = useState(senderEmail ?? "");
  const [subject, setSubject] = useState("");
  const [recipientPickerOpen, setRecipientPickerOpen] = useState(false);
  const [activeRecipient, setActiveRecipient] = useState(0);
  const [review, setReview] = useState<MessageReview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<MessageRecord | null>(null);
  const editor = useRef<HTMLDivElement>(null);
  const recipientInput = useRef<HTMLInputElement>(null);
  const recipientListId = useId();
  const inFlight = useRef(false);
  const client = useQueryClient();
  const history = useQuery({ queryKey: ["messages", userId], queryFn: ({ signal }) => getMessages(userId, signal) });
  const selectedIds = new Set(selected);
  const selectedRows = recipients.filter(row => selectedIds.has(row.user_id));
  const matching = recipients.filter(row => !selectedIds.has(row.user_id) && `${row.name} ${row.email ?? ""}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const activeIndex = Math.max(0, Math.min(activeRecipient, matching.length - 1));
  function addRecipient(id: string) {
    setSelected(current => current.includes(id) ? current : [...current, id]);
    setSearch(""); setActiveRecipient(0); setRecipientPickerOpen(true);
    recipientInput.current?.focus();
  }
  async function prepare() {
    if (inFlight.current || !editor.current) return;
    inFlight.current = true; setPending(true); setError("");
    const scope = captureSessionScope();
    try {
      const result = await previewMessage(userId, subject, readMessageEditor(editor.current), selectedRows, sender.trim());
      if (scope.isCurrent()) setReview(result);
    } catch (caught) {
      if (scope.isCurrent()) setError(caught instanceof Error && caught.message === "http-503"
        ? (en ? "Account emails are temporarily unavailable. Try reviewing again." : "Os e-mails das contas estão temporariamente indisponíveis. Tente revisar novamente.")
        : caught instanceof Error && caught.message === "http-422"
          ? (en ? "Check the sender, subject, message, and recipients. An alternate sender must use @karlbruder.com and cannot belong to another account." : "Confira o remetente, o assunto, a mensagem e os destinatários. Um remetente alternativo deve usar @karlbruder.com e não pode pertencer a outra conta.")
          : (en ? "Could not prepare the review. Try again." : "Não foi possível preparar a revisão. Tente novamente."));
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
      <div className="message-envelope">
        <div className="message-envelope-row"><label className="message-envelope-label" htmlFor={`${recipientListId}-sender`}>{en ? "From" : "De"}</label><input id={`${recipientListId}-sender`} className="message-subject-input" type="email" autoComplete="email" maxLength={320} value={sender} onChange={event => setSender(event.target.value)} /></div>
        <div className="message-envelope-row message-to-row">
          <label className="message-envelope-label" htmlFor={`${recipientListId}-input`}>{en ? "To" : "Para"}</label>
          <div className="message-recipient-field" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setRecipientPickerOpen(false); }}>
            <div className="message-recipient-input-wrap">
              {selectedRows.map(row => <span className="message-recipient-chip" key={row.user_id} title={row.email ? `${row.name} — ${row.email}` : row.name}>
                <span>{row.name}{row.email && <span className="message-chip-email"> &lt;{row.email}&gt;</span>}</span>
                <button type="button" aria-label={`${en ? "Remove" : "Remover"} ${row.name}`} onClick={() => setSelected(current => current.filter(id => id !== row.user_id))}>×</button>
              </span>)}
              <input ref={recipientInput} id={`${recipientListId}-input`} role="combobox" aria-autocomplete="list" aria-controls={recipientListId} aria-expanded={recipientPickerOpen} aria-activedescendant={recipientPickerOpen && matching[activeIndex] ? `${recipientListId}-${activeIndex}` : undefined}
                value={search} placeholder={selected.length ? (en ? "Add recipient" : "Adicionar destinatário") : (en ? "Search recipients" : "Buscar destinatários")}
                onFocus={() => setRecipientPickerOpen(true)} onChange={event => { setSearch(event.target.value); setActiveRecipient(0); setRecipientPickerOpen(true); }}
                onKeyDown={event => {
                  if (event.key === "Escape") { setRecipientPickerOpen(false); return; }
                  if (event.key === "ArrowDown") { event.preventDefault(); setRecipientPickerOpen(true); setActiveRecipient(index => Math.min(index + 1, matching.length - 1)); }
                  if (event.key === "ArrowUp") { event.preventDefault(); setActiveRecipient(index => Math.max(index - 1, 0)); }
                  if (event.key === "Enter" && recipientPickerOpen && matching[activeIndex]) { event.preventDefault(); addRecipient(matching[activeIndex].user_id); }
                }} />
            </div>
            {recipientPickerOpen && <div className="message-recipient-menu">
              <div className="message-recipient-menu-actions"><button type="button" onMouseDown={event => event.preventDefault()} onClick={() => { setSelected(recipients.map(row => row.user_id)); setSearch(""); setActiveRecipient(0); recipientInput.current?.focus(); }}>{en ? "Select all" : "Selecionar todos"}</button>
                <button type="button" disabled={!selected.length} onMouseDown={event => event.preventDefault()} onClick={() => { setSelected([]); recipientInput.current?.focus(); }}>{en ? "Clear selection" : "Limpar seleção"}</button></div>
              <div id={recipientListId} role="listbox" aria-label={en ? "Available recipients" : "Destinatários disponíveis"} className="message-recipient-options">
                {matching.map((row, index) => <div role="option" aria-selected="false" id={`${recipientListId}-${index}`} key={row.user_id} className={`message-recipient-option${index === activeIndex ? " message-recipient-option-active" : ""}`} onMouseEnter={() => setActiveRecipient(index)} onMouseDown={event => event.preventDefault()} onClick={() => addRecipient(row.user_id)}>
                  <span className="message-recipient-name">{row.name}</span><span className="message-recipient-email">{row.email ?? (en ? "Email unavailable" : "E-mail indisponível")}</span>
                </div>)}
                {!matching.length && <p className="message-recipient-empty">{selected.length === recipients.length && recipients.length ? (en ? "All recipients selected." : "Todos os destinatários selecionados.") : (en ? "No recipients found." : "Nenhum destinatário encontrado.")}</p>}
              </div>
            </div>}
          </div>
        </div>
        <div className="message-envelope-row"><label className="message-envelope-label" htmlFor={`${recipientListId}-subject`}>{en ? "Subject" : "Assunto"}</label><input id={`${recipientListId}-subject`} className="message-subject-input" maxLength={200} value={subject} onChange={event => setSubject(event.target.value)} /></div>
      </div>
      <p className="message-recipient-summary">{en ? "Use your account email or an @karlbruder.com address not registered to another account." : "Use o e-mail da sua conta ou um endereço @karlbruder.com que não esteja cadastrado em outra conta."}</p>
      <p className="message-recipient-summary" aria-live="polite">{en ? `${selected.length} selected. Each person receives a separate email.` : `${selected.length} selecionado(s). Cada pessoa recebe um e-mail individual.`}</p>
      <MessageEditor ref={editor} en={en} />
      {error && !review && <p role="alert">{error}</p>}
      <button className="staff-primary-button" type="button" disabled={pending || !selected.length || !subject.trim() || !sender.trim()} onClick={() => void prepare()}>{en ? "Review email" : "Revisar e-mail"}</button>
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
