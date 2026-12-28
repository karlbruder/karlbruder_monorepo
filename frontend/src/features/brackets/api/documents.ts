import { request } from "@/features/brackets/api/request";
import type { TournamentDocument } from "@/features/brackets/api/schemas";
import { captureSessionScope } from "@/lib/session-scope";

export const getPolicyDocuments = (id: number, signal?: AbortSignal) =>
  request<Record<string, TournamentDocument>>(`/tournaments/${id}/policy-documents`, signal);

export const getAdditionalDocuments = (id: number, account: string, signal?: AbortSignal) =>
  request<TournamentDocument[]>(`/tournaments/${id}/documents`, signal, account);

export async function getDocumentBlob(
  id: number,
  doc: TournamentDocument,
  signal?: AbortSignal,
  account?: string,
): Promise<Blob> {
  const scope = captureSessionScope();
  if (!doc.purpose && !account) throw new Error("signInToViewDocument");
  const downloadSignal = signal ? AbortSignal.any([signal, scope.signal]) : scope.signal;
  const collection = doc.purpose ? `policy-documents/${doc.purpose}` : "documents";
  const result = await request<{ download_url: string }>(
    `/tournaments/${id}/${collection}/${doc.id}/download-url`,
    downloadSignal,
    account,
  );
  scope.throwIfChanged();
  const url = new URL(result.download_url);
  if (!["https:", "http:"].includes(url.protocol)) throw new Error("invalidDocumentUrl");
  const response = await fetch(url.href, { credentials: "omit", signal: downloadSignal });
  if (!response.ok) throw new Error("couldNotOpenDocument");
  const blob = await response.blob();
  scope.throwIfChanged();
  if (!blob.size || !["application/pdf", "image/png", "image/jpeg"].includes(blob.type)) {
    throw new Error("invalidFile");
  }
  return blob;
}

export const getBracketCover = (id: number, signal?: AbortSignal) =>
  request<{ url: string | null }>(`/tournaments/${id}/bracket-cover`, signal);
