import { captureSessionScope } from "@/lib/session-scope";
import { apiFetch } from "@/lib/api-client";
import { uploadFileToPresignedUrl } from "@/features/tournament/api/presigned-upload";
import type { AdditionalTournamentDocument, DocumentPurpose, ParentalConsentFormUploadUrl, StaffTournament, StaffPolicyDocument, StaffPolicyDocuments } from "@/features/tournament/api/schemas";

export class StaffTournamentError extends Error {
  readonly status: number;
  readonly detail: unknown;
  readonly code: string | undefined;
  constructor(status: number, detail: unknown, code?: string) {
    super(`Tournament request failed: ${status}`);
    this.status = status;
    this.detail = detail;
    this.code = code;
  }
}

async function request<T>(userId: string, path = "", init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(`/staff/tournaments${path}`, {
    ...init,
    headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const detail = body && typeof body === "object" && "detail" in body ? body.detail : null;
    const code = body && typeof body === "object" && "code" in body && typeof body.code === "string" ? body.code : undefined;
    throw new StaffTournamentError(response.status, detail, code);
  }
  return response.status === 204 ? undefined as T : response.json();
}

export function listStaffTournaments(userId: string, offset: number, signal?: AbortSignal) {
  return request<{ items: StaffTournament[]; total: number }>(userId, `?limit=20&offset=${offset}`, { signal });
}
export async function listAllStaffTournaments(userId: string, signal?: AbortSignal) {
  const tournaments: StaffTournament[] = [];
  let offset = 0;
  while (true) {
    const page = await listStaffTournaments(userId, offset, signal);
    tournaments.push(...page.items);
    offset += page.items.length;
    if (offset >= page.total || page.items.length === 0) return tournaments;
  }
}

export function getStaffTournament(userId: string, id: string, signal?: AbortSignal) {
  return request<StaffTournament>(userId, `/${encodeURIComponent(id)}`, { signal });
}
export function saveStaffTournament(userId: string, values: Record<string, unknown>, id?: string) {
  return request<StaffTournament>(userId, id ? `/${encodeURIComponent(id)}` : "", { method: id ? "PATCH" : "POST", body: JSON.stringify(values) });
}
export function deleteStaffTournament(userId: string, id: string) {
  return request<void>(userId, `/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function getStaffPolicyDocuments(userId: string, tournamentId: number, signal?: AbortSignal): Promise<StaffPolicyDocuments> {
  const response = await apiFetch(`/tournaments/${tournamentId}/policy-documents`, { signal }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new StaffTournamentError(response.status, null);
  return response.json();
}

export async function publishStaffTournamentDocument(
  userId: string,
  tournamentId: number,
  file: File,
  title: string | undefined,
  purpose?: DocumentPurpose,
) {
  const scope = captureSessionScope();
  const collection = purpose ? `policy-documents/${purpose}` : "documents";
  const path = `/${tournamentId}/${collection}`;
  const { storage_key, upload_url, required_headers } = await request<ParentalConsentFormUploadUrl>(userId, `${path}/upload-url`, { method: "POST" });
  scope.throwIfChanged();
  await uploadFileToPresignedUrl(upload_url, file, required_headers);
  scope.throwIfChanged();
  const init = {
    method: "POST", body: JSON.stringify({ storage_key, original_file_name: file.name, title }),
  };
  return purpose
    ? { purpose, document: await request<StaffPolicyDocument>(userId, path, init) }
    : { purpose, document: await request<AdditionalTournamentDocument>(userId, path, init) };
}

export type ManageDocumentAction =
  | { action: "rename"; title: string }
  | { action: "visibility"; isPublic: boolean }
  | { action: "remove" }
  | { action: "replace"; file: File; purpose?: DocumentPurpose };

export async function manageTournamentDocument(
  userId: string,
  tournamentId: number,
  documentId: number,
  action: ManageDocumentAction,
) {
  const scope = captureSessionScope();
  const path = `/${tournamentId}/documents/${documentId}`;
  if (action.action === "rename") {
    return request(userId, path, { method: "PATCH", body: JSON.stringify({ title: action.title.trim() }) });
  }
  if (action.action === "visibility") {
    return request(userId, path, {
      method: "PATCH",
      body: JSON.stringify({ is_public: action.isPublic }),
    });
  }
  if (action.action === "remove") return request(userId, path, { method: "DELETE" });

  const collection = action.purpose ? `policy-documents/${action.purpose}` : "documents";
  const upload = await request<ParentalConsentFormUploadUrl>(userId, `/${tournamentId}/${collection}/upload-url`, { method: "POST" });
  scope.throwIfChanged();
  await uploadFileToPresignedUrl(upload.upload_url, action.file, upload.required_headers);
  scope.throwIfChanged();
  return request(userId, `${path}/versions`, {
    method: "POST", body: JSON.stringify({ storage_key: upload.storage_key, original_file_name: action.file.name }),
  });
}

export async function publishTournamentCover(
  userId: string,
  tournamentId: number,
  file: File,
) {
  const scope = captureSessionScope();
  const path = `/${tournamentId}/cover`;
  const upload = await request<ParentalConsentFormUploadUrl>(userId, `${path}/upload-url`, { method: "POST" });
  scope.throwIfChanged();
  await uploadFileToPresignedUrl(upload.upload_url, file, upload.required_headers);
  scope.throwIfChanged();
  return request(userId, path, {
    method: "POST",
    body: JSON.stringify({ storage_key: upload.storage_key, original_file_name: file.name }),
  });
}

export async function publishTournamentFile(
  userId: string,
  tournamentId: number,
  file: File,
  title: string,
  purpose?: DocumentPurpose
) {
  const scope = captureSessionScope();

  const collection = purpose
    ? `policy-documents/${purpose}`
    : "documents";

  const path = `/${tournamentId}/${collection}`;

  const upload =
    await request<ParentalConsentFormUploadUrl>(
      userId,
      `${path}/upload-url`,
      {
        method: "POST",
      }
    );

  scope.throwIfChanged();

  await uploadFileToPresignedUrl(
    upload.upload_url,
    file,
    upload.required_headers
  );

  scope.throwIfChanged();

  return request(
    userId,
    path,
    {
      method: "POST",
      body: JSON.stringify({
        storage_key: upload.storage_key,
        original_file_name: file.name,
        ...(purpose ? {} : { title }),
      }),
    }
  );
}

export async function getStaffTournamentCover(userId: string, tournamentId: number, signal?: AbortSignal) {
  const response = await apiFetch(`/tournaments/${tournamentId}/bracket-cover`, { signal }, { authentication: "optional", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  return response.json() as Promise<{ url: string | null }>;
}

export function removeTournamentCover(userId: string, tournamentId: number) {
  return request<void>(userId, `/${tournamentId}/cover`, { method: "DELETE" });
}
