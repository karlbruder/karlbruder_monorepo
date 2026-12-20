import { useTranslation } from "react-i18next";
import type { messagingTranslations } from "@/locales/messaging";
import { useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EditDialog } from "@/components/edit-dialog";
import { captureSessionScope } from "@/lib/session-scope";
import { confirmMessage, getMessages, previewMessage } from "@/features/messaging/api/messages";
import type { MessageRecord, MessageReview, Recipient } from "@/features/messaging/api/messages";
import { MessageEditor } from "@/features/messaging/components/message-editor";
import type { MessageEditorHandle } from "@/features/messaging/components/message-editor";
import { MessageRendered } from "@/features/messaging/components/message-rendered";
import { attachmentTypes, inlineTypes, useMessageDraftFiles } from "@/features/messaging/hooks/use-message-draft-files";
import { prepareMessageHtml } from "@/features/messaging/utils/prepare-message-html";
import "@/features/messaging/components/message-composer.css";

type Props = { userId: string; senderEmail: string | null; language: "pt" | "en"; recipients: Recipient[] };

export function MessageComposer({ userId, senderEmail, language, recipients }: Props) {
  const en = language === "en";
  const { t } = useTranslation("messaging", { lng: language });
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [sender, setSender] = useState(senderEmail ?? "");
  const [subject, setSubject] = useState("");
  const [recipientPickerOpen, setRecipientPickerOpen] = useState(false);
  const [activeRecipient, setActiveRecipient] = useState(0);
  const [review, setReview] = useState<MessageReview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<keyof typeof messagingTranslations.en | null>(null);
  const [sent, setSent] = useState<MessageRecord | null>(null);
  const editor = useRef<MessageEditorHandle>(null);
  const [editorGeneration, setEditorGeneration] = useState(0);
  const [expandedMessages, setExpandedMessages] = useState<number[]>([]);
  const draftFiles = useMessageDraftFiles(userId, language, editor);
  const imagePicker = useRef<HTMLInputElement>(null);
  const attachmentPicker = useRef<HTMLInputElement>(null);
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
    if (inFlight.current || draftFiles.isUploading() || draftFiles.failedFile || !editor.current) return;
    inFlight.current = true; setPending(true); setError(null);
    const scope = captureSessionScope();
    try {
      const namesByUrl = new Map(draftFiles.activeImages.map(({ url, file }) => [url, file.file_name]));
      const html = prepareMessageHtml(await editor.current.getHtml(), draftFiles.cidByUrl, namesByUrl);
      const result = await previewMessage(userId, subject, html, selectedRows, sender.trim(), draftFiles.attachments.map(file => file.id));
      if (scope.isCurrent()) setReview(result);
    } catch (caught) {
      if (scope.isCurrent()) setError(caught instanceof Error && caught.message === "unsupported-image"
        ? "externalImagesUnsupported"
        : caught instanceof Error && caught.message === "http-503"
        ? "accountEmailsUnavailable"
        : caught instanceof Error && caught.message === "http-413"
          ? "messageTooLarge"
        : caught instanceof Error && caught.message === "http-422"
          ? "invalidMessageDetails"
          : "reviewPreparationFailed");
    } finally { inFlight.current = false; setPending(false); }
  }
  async function send() {
    if (!review || inFlight.current) return;
    inFlight.current = true; setPending(true); setError(null);
    const scope = captureSessionScope();
    try {
      const result = await confirmMessage(userId, review.token);
      if (!scope.isCurrent()) return;
      setReview(null); setSent(result); setSelected([]); setSubject("");
      setEditorGeneration(generation => generation + 1);
      draftFiles.reset();
      await client.invalidateQueries({ queryKey: ["messages", userId] });
    } catch (caught) {
      if (!scope.isCurrent()) return;
      if (caught instanceof Error && caught.message === "http-409") {
        setReview(null);
        setError("reviewExpired");
      } else {
        setError("sendConfirmationFailed");
      }
    } finally { inFlight.current = false; setPending(false); }
  }
  const outcome = (value: string) => value === "accepted" ? (t("outcomeAccepted")) : value === "failed" ? (t("outcomeFailed")) : (t("outcomeUnresolved"));
  return <>
    <section className="review-card message-composer">
      <h2>{t("composeEmail")}</h2>
      <div className="message-envelope">
        <div className="message-envelope-row"><label className="message-envelope-label" htmlFor={`${recipientListId}-sender`}>{t("from")}</label><input id={`${recipientListId}-sender`} className="message-subject-input" type="email" autoComplete="email" maxLength={320} value={sender} onChange={event => setSender(event.target.value)} /></div>
        <div className="message-envelope-row message-to-row">
          <label className="message-envelope-label" htmlFor={`${recipientListId}-input`}>{t("to")}</label>
          <div className="message-recipient-field" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setRecipientPickerOpen(false); }}>
            <div className="message-recipient-input-wrap">
              {selectedRows.map(row => <span className="message-recipient-chip" key={row.user_id} title={row.email ? `${row.name} — ${row.email}` : row.name}>
                <span>{row.name}{row.email && <span className="message-chip-email"> &lt;{row.email}&gt;</span>}</span>
                <button type="button" aria-label={t("removeRecipientNamed", { name: row.name })} onClick={() => setSelected(current => current.filter(id => id !== row.user_id))}>×</button>
              </span>)}
              <input ref={recipientInput} id={`${recipientListId}-input`} role="combobox" aria-autocomplete="list" aria-controls={recipientListId} aria-expanded={recipientPickerOpen} aria-activedescendant={recipientPickerOpen && matching[activeIndex] ? `${recipientListId}-${activeIndex}` : undefined}
                value={search} placeholder={selected.length ? (t("addRecipient")) : (t("searchRecipients"))}
                onFocus={() => setRecipientPickerOpen(true)} onChange={event => { setSearch(event.target.value); setActiveRecipient(0); setRecipientPickerOpen(true); }}
                onKeyDown={event => {
                  if (event.key === "Escape") { setRecipientPickerOpen(false); return; }
                  if (event.key === "ArrowDown") { event.preventDefault(); setRecipientPickerOpen(true); setActiveRecipient(index => Math.min(index + 1, matching.length - 1)); }
                  if (event.key === "ArrowUp") { event.preventDefault(); setActiveRecipient(index => Math.max(index - 1, 0)); }
                  if (event.key === "Enter" && recipientPickerOpen && matching[activeIndex]) { event.preventDefault(); addRecipient(matching[activeIndex].user_id); }
                }} />
            </div>
            {recipientPickerOpen && <div className="message-recipient-menu">
              <div className="message-recipient-menu-actions"><button type="button" onMouseDown={event => event.preventDefault()} onClick={() => { setSelected(recipients.map(row => row.user_id)); setSearch(""); setActiveRecipient(0); recipientInput.current?.focus(); }}>{t("selectAll")}</button>
                <button type="button" disabled={!selected.length} onMouseDown={event => event.preventDefault()} onClick={() => { setSelected([]); recipientInput.current?.focus(); }}>{t("clearSelection")}</button></div>
              <div id={recipientListId} role="listbox" aria-label={t("availableRecipients")} className="message-recipient-options">
                {matching.map((row, index) => <div role="option" aria-selected="false" id={`${recipientListId}-${index}`} key={row.user_id} className={`message-recipient-option${index === activeIndex ? " message-recipient-option-active" : ""}`} onMouseEnter={() => setActiveRecipient(index)} onMouseDown={event => event.preventDefault()} onClick={() => addRecipient(row.user_id)}>
                  <span className="message-recipient-name">{row.name}</span><span className="message-recipient-email">{row.email ?? (t("emailUnavailable"))}</span>
                </div>)}
                {!matching.length && <p className="message-recipient-empty">{selected.length === recipients.length && recipients.length ? (t("allRecipientsSelected")) : (t("noRecipientsFound"))}</p>}
              </div>
            </div>}
          </div>
        </div>
        <div className="message-envelope-row"><label className="message-envelope-label" htmlFor={`${recipientListId}-subject`}>{t("subject")}</label><input id={`${recipientListId}-subject`} className="message-subject-input" maxLength={200} value={subject} onChange={event => setSubject(event.target.value)} /></div>
      </div>
      <p className="message-recipient-summary">{t("senderAddressInstructions")}</p>
      <p className="message-recipient-summary" aria-live="polite">{t("selectedRecipients", { count: selected.length })}</p>
      <MessageEditor key={editorGeneration} ref={editor} language={language} onImagesChange={draftFiles.setImageUrls} onImageUpload={async file => {
        const url = await draftFiles.addFile(file, "inline", true);
        if (!url) throw new Error("Image upload failed");
        return url;
      }}>
        <button type="button" disabled={draftFiles.uploading || pending} onClick={() => imagePicker.current?.click()}>
          {t("insertImage")}
        </button>
        <input ref={imagePicker} type="file" hidden aria-label={t("insertImage")}
          disabled={draftFiles.uploading || pending} accept={inlineTypes} onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file && !inFlight.current) void draftFiles.addFile(file, "inline");
          }} />
        <button type="button" disabled={draftFiles.uploading || pending} onClick={() => attachmentPicker.current?.click()}>
          {t("attachFile")}
        </button>
        <input ref={attachmentPicker} type="file" hidden aria-label={t("attachFile")}
          disabled={draftFiles.uploading || pending} accept={attachmentTypes} onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file && !inFlight.current) void draftFiles.addFile(file, "attachment");
          }} />
      </MessageEditor>
      <p className="message-recipient-summary">
        {t("attachmentInstructions")}
      </p>
      {(draftFiles.activeImages.length > 0 || draftFiles.attachments.length > 0) && <ul className="message-draft-files">
        {draftFiles.activeImages.map(({ url, file }) => <li key={file.id}>
          <span>{t("inlineImage")}: {file.file_name}</span>
          <button type="button" disabled={pending || draftFiles.uploading} aria-label={t("removeImageNamed", { name: file.file_name })}
            onClick={() => draftFiles.removeImage(url)}>{t("remove")}</button>
        </li>)}
        {draftFiles.attachments.map(file => <li key={file.id}>
          <span>{t("attachment")}: {file.file_name}</span>
          <button type="button" disabled={pending || draftFiles.uploading} aria-label={t("removeAttachmentNamed", { name: file.file_name })}
            onClick={() => draftFiles.removeAttachment(file.id)}>{t("remove")}</button>
        </li>)}
      </ul>}
      {draftFiles.uploading && <p role="status">{t("uploadingFile")} <button type="button" onClick={draftFiles.cancelUpload}>{t("cancelUpload")}</button></p>}
      {draftFiles.fileError && <p role="alert">{draftFiles.fileError}</p>}
      {draftFiles.failedFile && <p>{draftFiles.failedFile.file.name} <button type="button" onClick={() => void draftFiles.addFile(draftFiles.failedFile!.file, draftFiles.failedFile!.kind)}>{t("retryUpload")}</button> <button type="button" onClick={draftFiles.clearFailure}>{t("removeFailedFile")}</button></p>}
      {error && !review && <p role="alert">{t(error)}</p>}
      <button className="staff-primary-button" type="button" disabled={pending || draftFiles.uploading || !!draftFiles.failedFile || !selected.length || !subject.trim() || !sender.trim()} onClick={() => void prepare()}>{t("reviewEmail")}</button>
    </section>
    {sent && <p role="status">{t("messageProcessed")}</p>}
    <section className="review-card message-history"><h2>{t("messageHistory")}</h2>
      <p>{t("messageHistoryDescription")}</p>
      {history.isPending && <p role="status">{t("loadingHistory")}</p>}
      {history.isError && <p role="alert">{t("historyLoadFailed")} <button onClick={() => void history.refetch()}>{t("retry")}</button></p>}
      {history.data?.length === 0 && <p>{t("emptyHistory")}</p>}
      {history.data?.map(message => <details key={message.id} onToggle={event => {
        const open = event.currentTarget.open;
        setExpandedMessages(current => open ? current.includes(message.id) ? current : [...current, message.id]
          : current.filter(id => id !== message.id));
      }}><summary>{message.subject} — {new Date(message.created_at).toLocaleString(en ? "en-US" : "pt-BR")}</summary><p>{t("sender")}: {message.sender}</p><p>{t("authorId")}: {message.author_id}</p>{expandedMessages.includes(message.id) && <MessageRendered userId={userId} html={message.html} files={message.files} language={language} showDownloads />}<ul>{message.recipients.map(row => <li key={row.user_id}>{row.name} — {row.destination ?? (t("emailUnavailable"))} — {outcome(row.outcome)}</li>)}</ul></details>)}
    </section>
    {review && <EditDialog title={t("reviewEmail")} closeLabel={t("close")} busy={pending} onClose={() => { setReview(null); setError(null); }}>
      <p><strong>{t("sender")}:</strong> {review.sender}</p><p><strong>{t("subject")}:</strong> {review.subject}</p>
      <MessageRendered userId={userId} html={review.html} files={review.files} language={language} />
      <h3>{t("recipientCount", { count: review.count })}</h3>
      <ul>{review.recipients.map(row => <li key={row.user_id}>{row.name} — {row.email ?? (t("emailUnavailable"))}</li>)}</ul>
      {error && <p role="alert">{t(error)}</p>}
      <div className="edit-dialog-actions"><button type="button" className="staff-primary-button" disabled={pending} onClick={() => void send()}>{pending ? (t("sending")) : (t("confirmAndSend"))}</button><button type="button" disabled={pending} onClick={() => { setReview(null); setError(null); }}>{t("backToEdit")}</button></div>
    </EditDialog>}
  </>;
}
