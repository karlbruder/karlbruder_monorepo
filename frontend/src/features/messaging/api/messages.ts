import { apiFetch } from "@/lib/api-client";

export type Recipient = { user_id: string; name: string; email: string | null };
export type TextRun = { text: string; bold: boolean; italic: boolean; size: "small" | "normal" | "large" };
export type MessageReview = { token: string; sender: string; subject: string; html: string; count: number; recipients: Recipient[] };
export type MessageRecord = { id: number; sender: string; author_id: string; subject: string; html: string; created_at: string; recipients: { user_id: string; name: string; destination: string | null; outcome: string }[] };

async function request<T>(userId: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(`/staff/messaging/${path}`, { ...init, headers: init.body ? { "Content-Type": "application/json" } : undefined }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  return response.json();
}

export function previewMessage(userId: string, subject: string, paragraphs: { runs: TextRun[] }[], recipients: Recipient[], sender: string) {
  return request<MessageReview>(userId, "preview", { method: "POST", body: JSON.stringify({ sender, subject, paragraphs, recipients: recipients.map(({ user_id, name }) => ({ user_id, name })) }) });
}
export function confirmMessage(userId: string, token: string) {
  return request<MessageRecord>(userId, "confirm", { method: "POST", body: JSON.stringify({ token }) });
}
export function getMessages(userId: string, signal?: AbortSignal) {
  return request<MessageRecord[]>(userId, "messages", { signal });
}
export function getDefaultSender(userId: string) {
  return request<{ sender: string }>(userId, "default-sender");
}
