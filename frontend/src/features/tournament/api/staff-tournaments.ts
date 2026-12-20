import { captureSessionScope } from "@/lib/session-scope";
import { apiFetch } from "@/lib/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { uploadFileToPresignedUrl, type AdditionalTournamentDocument, type DocumentPurpose, type ParentalConsentFormUploadUrl } from "@/features/tournament/api/tournaments";
import { additionalTournamentDocumentsKey } from "@/features/tournament/api/use-additional-tournament-documents";

export type StaffTournament = {
  id: number;
  name: string;
  slug: string;
  starts_at: string;
  is_internal: boolean;
  is_registration_closed: boolean;
  refunds_allowed?: boolean;
  [key: string]: unknown;
};

export class StaffTournamentError extends Error {
  readonly status: number;
  readonly detail: unknown;
  constructor(status: number, detail: unknown) {
    super(`Tournament request failed: ${status}`);
    this.status = status;
    this.detail = detail;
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
    throw new StaffTournamentError(response.status, detail);
  }
  return response.status === 204 ? undefined as T : response.json();
}

export function useStaffTournaments(userId: string, offset: number) {
  return useQuery({ queryKey: ["staff-tournaments", userId, offset], queryFn: ({ signal }) => request<{ items: StaffTournament[]; total: number }>(userId, `?limit=20&offset=${offset}`, { signal }) });
}
export function useStaffTournament(userId: string, id: string, visitId: string) {
  return useQuery({ queryKey: ["staff-tournament", userId, id, visitId], queryFn: ({ signal }) => request<StaffTournament>(userId, `/${encodeURIComponent(id)}`, { signal }) });
}
export function saveStaffTournament(userId: string, values: Record<string, unknown>, id?: string) {
  return request<StaffTournament>(userId, id ? `/${encodeURIComponent(id)}` : "", { method: id ? "PUT" : "POST", body: JSON.stringify(values) });
}
export function deleteStaffTournament(userId: string, id: string) {
  return request<void>(userId, `/${encodeURIComponent(id)}`, { method: "DELETE" });
}

type StaffPolicyDocument = {
  id: number;
  document_id: number;
  title: string;
  original_file_name: string;
};

type StaffPolicyDocuments = Partial<Record<DocumentPurpose, StaffPolicyDocument>>;

function policyDocumentsKey(userId: string, tournamentId: number) {
  return ["staff-policy-documents", userId, tournamentId];
}

export function useStaffPolicyDocuments(userId: string, tournamentId: number) {
  return useQuery({
    queryKey: policyDocumentsKey(userId, tournamentId),
    queryFn: async ({ signal }): Promise<StaffPolicyDocuments> => {
      const response = await apiFetch(`/tournaments/${tournamentId}/policy-documents`, { signal }, { authentication: "required", expectedAccountId: userId });
      if (!response.ok) throw new StaffTournamentError(response.status, null);
      return response.json();
    },
  });
}

export function usePublishTournamentDocument(userId: string, tournamentId: number, purpose?: DocumentPurpose) {
  const client = useQueryClient();
  return useMutation({
    onMutate: () => captureSessionScope(),
    mutationFn: async ({ file, title }: { file: File; title?: string }) => {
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
    },
    onSuccess: async (result, _variables, scope) => {
      if (!scope.isCurrent()) return;
      if (result.purpose) {
        const queryKey = policyDocumentsKey(userId, tournamentId);
        await client.cancelQueries({ queryKey });
        if (!scope.isCurrent()) return;
        const purpose = result.purpose;
        client.setQueryData<StaffPolicyDocuments>(queryKey, (current) => ({ ...current, [purpose]: result.document }));
        void client.invalidateQueries({ queryKey: ["tournaments"], refetchType: "none" });
        void client.invalidateQueries({ queryKey: ["competition-cover"] });
      } else {
        const queryKey = additionalTournamentDocumentsKey(userId, tournamentId);
        await client.cancelQueries({ queryKey });
        if (!scope.isCurrent()) return;
        client.setQueryData<AdditionalTournamentDocument[]>(queryKey, (current) => [
          ...(current ?? []).filter(document => document.id !== result.document.id), result.document,
        ]);
        void client.invalidateQueries({ queryKey });
      }
    },
  });
}

type ManageDocumentAction =
  | { action: "rename"; title: string }
  | { action: "remove" }
  | { action: "replace"; file: File; purpose?: DocumentPurpose };

export function useManageTournamentDocument(userId: string, tournamentId: number, documentId: number) {
  const client = useQueryClient();
  return useMutation({
    onMutate: () => captureSessionScope(),
    mutationFn: async (action: ManageDocumentAction) => {
      const scope = captureSessionScope();
      const path = `/${tournamentId}/documents/${documentId}`;
      if (action.action === "rename") {
        return request(userId, path, { method: "PATCH", body: JSON.stringify({ title: action.title.trim() }) });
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
    },
    onSuccess: async (_result, _action, scope) => {
      if (!scope.isCurrent()) return;
      await Promise.all([
        client.invalidateQueries({ queryKey: policyDocumentsKey(userId, tournamentId) }),
        client.invalidateQueries({ queryKey: additionalTournamentDocumentsKey(userId, tournamentId) }),
        client.invalidateQueries({ queryKey: ["tournaments"] }),
        client.invalidateQueries({ queryKey: ["competition-cover"] }),
      ]);
    },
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
