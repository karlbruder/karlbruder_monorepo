import { apiFetch } from "@/lib/api-client";
import { captureSessionScope } from "@/lib/session-scope";

export type Recipient = { user_id: string; name: string; email: string | null };
export type MessageFileKind = "inline" | "attachment";
export type MessageFile = {
  id: number;
  kind: MessageFileKind;
  file_name: string;
  content_type: string;
  size_bytes: number;
  cid: string | null;
};
export type MessageReview = { token: string; sender: string; subject: string; html: string; count: number; recipients: Recipient[]; files?: MessageFile[] };
export type MessageRecord = { id: number; sender: string; author_id: string; subject: string; html: string; created_at: string; recipients: { user_id: string; name: string; destination: string | null; outcome: string }[]; files?: MessageFile[] };

async function request(userId: string, path: string, init: RequestInit = {}) {
  const response = await apiFetch(`/staff/messaging/${path}`, init, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  return response;
}

async function requestJson<T>(userId: string, path: string, init?: RequestInit): Promise<T> {
  return (await request(userId, path, init)).json();
}

function json(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export function previewMessage(userId: string, subject: string, html: string, recipients: Recipient[], sender: string, attachmentIds: number[]) {
  return requestJson<MessageReview>(userId, "preview", json({ sender, subject, html,
    attachment_ids: attachmentIds, recipients: recipients.map(({ user_id, name }) => ({ user_id, name })) }));
}
export function confirmMessage(userId: string, token: string) {
  return requestJson<MessageRecord>(userId, "messages", json({ token }));
}
export function getMessages(userId: string, signal?: AbortSignal) {
  return requestJson<MessageRecord[]>(userId, "messages", { signal });
}
export function getDefaultSender(userId: string) {
  return requestJson<{ sender: string }>(userId, "default-sender");
}
export async function uploadMessageFile(userId: string, file: File, kind: MessageFileKind, signal?: AbortSignal) {
  const scope = captureSessionScope();
  const combined = signal ? AbortSignal.any([signal, scope.signal]) : scope.signal;
  const prepared = await requestJson<{ id: number; upload_url: string; required_headers: Record<string, string> }>(
    userId, "files", { ...json({ name: file.name, content_type: file.type, size_bytes: file.size, kind }), signal: combined },
  );
  try {
    const uploaded = await fetch(prepared.upload_url, { method: "PUT", headers: prepared.required_headers, body: file, signal: combined });
    if (!uploaded.ok) throw new Error(`http-${uploaded.status}`);
    scope.throwIfChanged();
    return await requestJson<MessageFile>(userId, `files/${prepared.id}/complete`, { method: "POST", signal: combined });
  } catch (error) {
    if (scope.isCurrent()) await deleteMessageDraftFile(userId, prepared.id).catch(() => {});
    throw error;
  }
}
export async function getMessageFile(userId: string, id: number, signal?: AbortSignal) {
  return (await request(userId, `files/${id}`, { signal })).blob();
}
export async function deleteMessageDraftFile(userId: string, id: number) {
  await request(userId, `files/${id}`, { method: "DELETE" });
}
