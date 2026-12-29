import { useTranslation } from "react-i18next";
import type { messagingTranslations } from "@/locales/messaging";
import { useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { EditDialog } from "@/components/edit-dialog";
import { captureSessionScope } from "@/lib/session-scope";
import { confirmMessage, previewMessage } from "@/features/messaging/api/messages";
import { MessageEditor } from "@/features/messaging/components/message-editor";
import type { MessageEditorHandle } from "@/features/messaging/components/message-editor";
import { MessageHistory } from "@/features/messaging/components/message-history";
import { MessageRecipientPicker } from "@/features/messaging/components/message-recipient-picker";
import { MessageRendered } from "@/features/messaging/components/message-rendered";
import { attachmentTypes, inlineTypes, useMessageDraftFiles } from "@/features/messaging/hooks/use-message-draft-files";
import { prepareMessageHtml } from "@/features/messaging/utils/prepare-message-html";
import "@/features/messaging/components/message-composer.css";
import type { MessageRecord, MessageReview, Recipient } from "@/features/messaging/api/schemas";

type Props = { userId: string; senderEmail: string | null; recipients: Recipient[] };

export function MessageComposer({ userId, senderEmail, recipients }: Props) {
  const { t } = useTranslation("messaging");
  const [selected, setSelected] = useState<string[]>([]);
  const [sender, setSender] = useState(senderEmail ?? "");
  const [subject, setSubject] = useState("");
  const [review, setReview] = useState<MessageReview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<keyof typeof messagingTranslations.en | null>(null);
  const [sent, setSent] = useState<MessageRecord | null>(null);
  const editor = useRef<MessageEditorHandle>(null);
  const [editorGeneration, setEditorGeneration] = useState(0);
  const draftFiles = useMessageDraftFiles(userId, editor);
  const imagePicker = useRef<HTMLInputElement>(null);
  const attachmentPicker = useRef<HTMLInputElement>(null);
  const draftRegion = useRef<HTMLElement>(null);
  const envelopeId = useId();
  const inFlight = useRef(false);
  const client = useQueryClient();
  const selectedIds = new Set(selected);
  const selectedRows = recipients.filter(row => selectedIds.has(row.user_id));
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
      draftRegion.current?.dispatchEvent(new Event("form-saved", { bubbles: true }));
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
  return <>
    <section ref={draftRegion} data-unsaved-region className="review-card message-composer">
      <h2>{t("composeEmail")}</h2>
      <div className="message-envelope">
        <div className="message-envelope-row"><label className="message-envelope-label" htmlFor={`${envelopeId}-sender`}>{t("from")}</label><input id={`${envelopeId}-sender`} className="message-subject-input" type="email" autoComplete="email" maxLength={320} value={sender} onChange={event => setSender(event.target.value)} /></div>
        <MessageRecipientPicker recipients={recipients} selected={selected} onSelectedChange={setSelected} />
        <div className="message-envelope-row"><label className="message-envelope-label" htmlFor={`${envelopeId}-subject`}>{t("subject")}</label><input id={`${envelopeId}-subject`} className="message-subject-input" maxLength={200} value={subject} onChange={event => setSubject(event.target.value)} /></div>
      </div>
      <p className="message-recipient-summary">{t("senderAddressInstructions")}</p>
      <p className="message-recipient-summary" aria-live="polite">{t("selectedRecipients", { count: selected.length })}</p>
      <MessageEditor key={editorGeneration} ref={editor} onImagesChange={draftFiles.setImageUrls} onImageUpload={async file => {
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
    <MessageHistory userId={userId} />
    {review && <EditDialog title={t("reviewEmail")} closeLabel={t("close")} busy={pending} onClose={() => { setReview(null); setError(null); }}>
      <p><strong>{t("sender")}:</strong> {review.sender}</p><p><strong>{t("subject")}:</strong> {review.subject}</p>
      <MessageRendered userId={userId} html={review.html} files={review.files} />
      <h3>{t("recipientCount", { count: review.count })}</h3>
      <ul>{review.recipients.map(row => <li key={row.user_id}>{row.name} — {row.email ?? (t("emailUnavailable"))}</li>)}</ul>
      {error && <p role="alert">{t(error)}</p>}
      <div className="edit-dialog-actions"><button type="button" className="staff-primary-button" disabled={pending} onClick={() => void send()}>{pending ? (t("sending")) : (t("confirmAndSend"))}</button><button type="button" disabled={pending} onClick={() => { setReview(null); setError(null); }}>{t("backToEdit")}</button></div>
    </EditDialog>}
  </>;
}
