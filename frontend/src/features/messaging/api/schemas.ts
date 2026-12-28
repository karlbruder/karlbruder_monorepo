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
