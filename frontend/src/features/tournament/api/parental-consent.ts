import { apiFetch } from "@/lib/api-client";
import { captureSessionScope } from "@/lib/session-scope";
import { uploadFileToPresignedUrl, type PresignedUploadUrl } from "@/features/tournament/api/presigned-upload";

export type ParentalConsentFormUploadUrl = PresignedUploadUrl;

export async function requestParentalConsentFormUploadUrl(
  tournamentId: number,
  userId: string,
): Promise<ParentalConsentFormUploadUrl> {
  const response = await apiFetch(
    `/tournaments/${tournamentId}/registrations/parental-consent-form/upload-url`,
    {
      method: "POST",
    },
    { authentication: "required", expectedAccountId: userId },
  );
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || !body || typeof body !== "object") {
    throw new Error(`http-${response.status}`);
  }
  const record = body as Record<string, unknown>;
  if (
    typeof record.storage_key !== "string" ||
    typeof record.upload_url !== "string" ||
    typeof record.expires_in_seconds !== "number" ||
    !record.required_headers ||
    typeof record.required_headers !== "object"
  ) {
    throw new Error("invalid-parental-consent-form-upload-url");
  }
  return body as ParentalConsentFormUploadUrl;
}

export async function stageParentalConsentForm(tournamentId: number, userId: string, file: File) {
  const scope = captureSessionScope();
  const upload = await requestParentalConsentFormUploadUrl(tournamentId, userId);
  scope.throwIfChanged();
  await uploadFileToPresignedUrl(upload.upload_url, file, upload.required_headers);
  scope.throwIfChanged();
  return upload.storage_key;
}

export async function submitParentalConsentForm(
  tournamentId: number, registrationNumber: string, userId: string,
  payload: { storage_key: string; original_file_name: string },
): Promise<void> {
  const response = await apiFetch(
    `/tournaments/${tournamentId}/registrations/${encodeURIComponent(registrationNumber)}/parental-consent-form`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }, { authentication: "required", expectedAccountId: userId },
  );
  if (!response.ok) throw new Error(`http-${response.status}`);
}

export async function downloadParentalConsentForm(tournamentId: number, number: string, userId: string): Promise<Blob> {
  const scope = captureSessionScope();
  const response = await apiFetch(
    `/tournaments/${tournamentId}/registrations/${encodeURIComponent(number)}/parental-consent-form`,
    {}, { authentication: "required", expectedAccountId: userId },
  );
  if (!response.ok) throw new Error(`http-${response.status}`);
  const body = await response.json();
  if (typeof body?.download_url !== "string" || !["application/pdf", "image/jpeg", "image/png"].includes(body?.content_type)) throw new Error("invalid-parental-consent-url");
  const url = new URL(body.download_url);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("invalid-parental-consent-url");
  scope.throwIfChanged();
  const download = await fetch(url.href, { credentials: "omit", signal: scope.signal });
  if (!download.ok) throw new Error(`parental-consent-download-${download.status}`);
  const file = new Blob([await download.arrayBuffer()], { type: body.content_type });
  scope.throwIfChanged();
  if (!file.size) throw new Error("invalid-parental-consent-file");
  return file;
}
