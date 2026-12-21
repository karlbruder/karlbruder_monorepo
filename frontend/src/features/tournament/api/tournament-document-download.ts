import { apiFetch } from "@/lib/api-client";
import { captureSessionScope } from "@/lib/session-scope";
import type { DocumentPurpose } from "@/features/tournament/api/tournament-event";

export async function downloadTournamentDocument(
  tournamentId: number, purpose: DocumentPurpose | undefined, versionId: number, userId: string,
): Promise<Blob> {
  const scope = captureSessionScope();
  const collection = purpose ? `policy-documents/${purpose}` : "documents";
  const response = await apiFetch(
    `/tournaments/${tournamentId}/${collection}/${versionId}/download-url`,
    {}, { authentication: "required", expectedAccountId: userId },
  );
  if (!response.ok) throw new Error(`http-${response.status}`);
  const body = await response.json();
  if (typeof body?.download_url !== "string") throw new Error("invalid-policy-download-url");
  const url = new URL(body.download_url);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("invalid-policy-download-url");
  scope.throwIfChanged();

  const download = await fetch(url.href, { credentials: "omit", signal: scope.signal });
  if (!download.ok) throw new Error(`policy-download-${download.status}`);
  const file = await download.blob();
  scope.throwIfChanged();
  if (!file.size || !["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
    throw new Error("invalid-policy-document");
  }
  return file;
}
