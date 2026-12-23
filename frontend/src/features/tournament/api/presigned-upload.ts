import { captureSessionScope } from "@/lib/session-scope";

export type PresignedUploadUrl = {
  storage_key: string;
  upload_url: string;
  expires_in_seconds: number;
  required_headers: Record<string, string>;
};

export async function uploadFileToPresignedUrl(
  uploadUrl: string,
  file: File,
  requiredHeaders: Record<string, string>,
): Promise<void> {
  const scope = captureSessionScope();
  scope.throwIfChanged();
  const headers = new Headers(requiredHeaders);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", file.type || "application/octet-stream");
  }
  const response = await fetch(uploadUrl, { method: "PUT", headers, body: file, signal: scope.signal });
  scope.throwIfChanged();
  if (!response.ok) {
    throw new Error(`presigned-upload-${response.status}`);
  }
}
