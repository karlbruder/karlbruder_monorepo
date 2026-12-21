import type { AdditionalTournamentDocument } from "@/features/tournament/api/tournament-event";
import { apiFetch } from "@/lib/api-client";

export async function listAdditionalTournamentDocuments(userId: string, tournamentId: number, signal?: AbortSignal): Promise<AdditionalTournamentDocument[]> {
  const response = await apiFetch(`/tournaments/${tournamentId}/documents`, { signal }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  const documents: unknown = await response.json();
  if (!Array.isArray(documents) || !documents.every(document => document
    && Number.isSafeInteger(document.id) && document.id > 0
    && Number.isSafeInteger(document.document_id) && document.document_id > 0
    && typeof document.title === "string" && document.title.trim().length > 0
    && typeof document.original_file_name === "string" && typeof document.content_type === "string")) {
    throw new Error("invalid-tournament-documents");
  }
  return documents;
}
