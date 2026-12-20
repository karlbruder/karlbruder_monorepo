import { type AppLanguage } from "@/lib/i18n";
import { captureSessionScope } from "@/lib/session-scope";
import { useId, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { uploadFileToPresignedUrl } from "@/features/tournament/api/tournaments";
import { StaffTournamentError } from "@/features/tournament/api/staff-tournaments";
import { useQuery } from "@tanstack/react-query";

const maxBytes = 10 * 1024 * 1024;

async function request(userId: string, path: string, init: RequestInit = {}) {
  const response = await apiFetch(path, {
    ...init,
    headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const detail = body && typeof body === "object" && "detail" in body ? body.detail : null;
    throw new StaffTournamentError(response.status, detail);
  }
  return response.status === 204 ? undefined : response.json();
}

export function StaffTournamentCover({
  userId,
  tournamentId,
  language,
  fileName,
}: {
  userId: string;
  tournamentId: number;
  language: AppLanguage;
  fileName?: string | null;
}) {
  const en = language === "en";
  const inputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const cover = useQuery({
    queryKey: ["competition-cover", tournamentId, userId],
    queryFn: async ({ signal }) => {
      const response = await apiFetch(`/tournaments/${tournamentId}/competition-cover`, { signal }, { authentication: "optional", expectedAccountId: userId });
      if (!response.ok) throw new Error(`http-${response.status}`);
      return response.json() as Promise<{ url: string | null }>;
    },
  });
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function refresh() {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["competition-cover"] }),
      client.invalidateQueries({ queryKey: ["staff-tournament"] }),
    ]);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || !file) return;
    if (!file.size) return setError(en ? "Choose a file with content." : "Selecione um arquivo com conteúdo.");
    if (file.type !== "image/png" && file.type !== "image/jpeg") {
      return setError(en ? "Choose a PNG or JPEG file." : "Escolha um arquivo PNG ou JPEG.");
    }
    if (file.size > maxBytes) return setError(en ? "Choose a file up to 10 MiB." : "Escolha um arquivo de até 10 MiB.");
    const scope = captureSessionScope();
    setPending(true);
    setError("");
    try {
      const upload = await request(userId, `/staff/tournaments/${tournamentId}/cover/upload-url`, { method: "POST" }) as {
        storage_key: string;
        upload_url: string;
        required_headers: Record<string, string>;
      };
      scope.throwIfChanged();
      await uploadFileToPresignedUrl(upload.upload_url, file, upload.required_headers);
      scope.throwIfChanged();
      await request(userId, `/staff/tournaments/${tournamentId}/cover`, {
        method: "POST",
        body: JSON.stringify({ storage_key: upload.storage_key, original_file_name: file.name }),
      });
      if (!scope.isCurrent()) return;
      setOpen(false);
      setFile(null);
      setSaved(en ? "Cover published." : "Capa publicada.");
      await refresh();
    } catch (caught) {
      if (!scope.isCurrent()) return;
      const status = caught instanceof StaffTournamentError ? caught.status : undefined;
      setError(
        status === 413
          ? (en ? "Choose a file up to 10 MiB." : "Escolha um arquivo de até 10 MiB.")
          : status === 415
            ? (en ? "Choose a PNG or JPEG file." : "Escolha um arquivo PNG ou JPEG.")
            : (en ? "Could not publish the cover. Try again." : "Não foi possível publicar a capa. Tente novamente."),
      );
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (pending) return;
    const scope = captureSessionScope();
    setPending(true);
    setError("");
    try {
      await request(userId, `/staff/tournaments/${tournamentId}/cover`, { method: "DELETE" });
      if (!scope.isCurrent()) return;
      setSaved(en ? "Cover removed." : "Capa removida.");
      await refresh();
    } catch {
      if (scope.isCurrent()) setError(en ? "Could not remove the cover. Try again." : "Não foi possível remover a capa. Tente novamente.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="review-card staff-tournament-documents" aria-labelledby={`${inputId}-title`}>
      <h2 id={`${inputId}-title`}>{en ? "Tournament cover" : "Capa do torneio"}</h2>
      <p>
        {en
          ? "This image is used on tournament cards and competition pages. It is not a registration document."
          : "Esta imagem aparece nos cartões do torneio e nas páginas da competição. Ela não é um documento da inscrição."}
      </p>
      {cover.data?.url ? (
        <p>
          <img src={cover.data.url} alt={en ? "Current tournament cover" : "Capa atual do torneio"} style={{ maxWidth: "100%", maxHeight: 180 }} />
          {fileName && <><br />{fileName}</>}
        </p>
      ) : (
        <p>{en ? "No cover published." : "Nenhuma capa publicada."}</p>
      )}
      <div className="staff-policy-actions">
        {cover.data?.url && (
          <button type="button" className="staff-document-danger" disabled={pending} onClick={() => void remove()}>
            {en ? "Remove" : "Remover"}
          </button>
        )}
        <button type="button" disabled={pending} onClick={() => { setOpen(current => !current); setError(""); }}>
          {cover.data?.url ? (en ? "Replace" : "Substituir") : (en ? "Upload file" : "Enviar arquivo")}
        </button>
      </div>
      {open && (
        <form className="staff-policy-upload" onSubmit={submit}>
          <label htmlFor={inputId}>{en ? "File" : "Arquivo"}</label>
          <input
            id={inputId}
            ref={fileInput}
            type="file"
            accept=".png,.jpg,.jpeg,image/png,image/jpeg"
            disabled={pending}
            onChange={event => { setFile(event.target.files?.[0] ?? null); setError(""); }}
          />
          <p>PNG {en ? "or" : "ou"} JPEG · {en ? "up to" : "até"} 10 MiB</p>
          {error && <p role="alert">{error}</p>}
          {pending && <p role="status">{en ? "Publishing cover..." : "Publicando capa..."}</p>}
          <div className="staff-policy-actions">
            <button type="submit" className="staff-primary-button" disabled={!file || pending}>
              {en ? "Publish cover" : "Publicar capa"}
            </button>
            <button type="button" disabled={pending} onClick={() => { setOpen(false); setFile(null); }}>
              {en ? "Cancel" : "Cancelar"}
            </button>
          </div>
        </form>
      )}
      {saved && !open && <p className="staff-policy-saved" role="status">{saved}</p>}
      {!open && error && <p role="alert">{error}</p>}
    </section>
  );
}
