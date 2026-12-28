import { useTranslation } from "react-i18next";
import { captureSessionScope } from "@/lib/session-scope";
import { useId, useRef, useState, type FormEvent } from "react";
import { publishTournamentCover, removeTournamentCover, StaffTournamentError } from "@/features/tournament/staff/api/staff-tournaments";
import { StaffTournamentCoverPanel } from "@/features/tournament/staff/components/staff-tournament-cover-panel";
import { useRefreshStaffTournamentCover, useStaffTournamentCover } from "@/features/tournament/staff/hooks/use-staff-tournament-cover";

const maxBytes = 10 * 1024 * 1024;

export function StaffTournamentCover({
  userId,
  tournamentId,
  fileName,
}: {
  userId: string;
  tournamentId: number;
  fileName?: string | null;
}) {
  const { t } = useTranslation("staffTournament");
  const { t: tCommon } = useTranslation("common");
  const inputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const cover = useStaffTournamentCover(userId, tournamentId);
  const refresh = useRefreshStaffTournamentCover();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || !file) return;
    if (!file.size) return setError(t("chooseFileWithContent"));
    if (file.type !== "image/png" && file.type !== "image/jpeg") {
      return setError(t("choosePngOrJpeg"));
    }
    if (file.size > maxBytes) return setError(t("chooseFileUpTo10Mib"));
    const scope = captureSessionScope();
    setPending(true);
    setError("");
    try {
      await publishTournamentCover(userId, tournamentId, file);
      if (!scope.isCurrent()) return;
      setOpen(false);
      setFile(null);
      setSaved(t("coverPublished"));
      await refresh();
    } catch (caught) {
      if (!scope.isCurrent()) return;
      const status = caught instanceof StaffTournamentError ? caught.status : undefined;
      setError(
        status === 413
          ? t("chooseFileUpTo10Mib")
          : status === 415
            ? t("choosePngOrJpeg")
            : t("couldNotPublishCover"),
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
      await removeTournamentCover(userId, tournamentId);
      if (!scope.isCurrent()) return;
      setSaved(t("coverRemoved"));
      await refresh();
    } catch {
      if (scope.isCurrent()) setError(t("couldNotRemoveCover"));
    } finally {
      setPending(false);
    }
  }

  return (
    <StaffTournamentCoverPanel
      preview={cover.data?.url ? (
        <p>
          <img src={cover.data.url} alt={t("currentTournamentCover")} style={{ maxWidth: "100%", maxHeight: 180 }} />
          {fileName && <><br />{fileName}</>}
        </p>
      ) : (
        <p>{t("noCoverPublished")}</p>
      )}
      actions={(
        <>
          {cover.data?.url && (
            <button type="button" className="staff-document-danger" disabled={pending} onClick={() => void remove()}>
              {tCommon("remove")}
            </button>
          )}
          <button type="button" disabled={pending} onClick={() => { setOpen(current => !current); setError(""); }}>
            {cover.data?.url ? tCommon("replace") : tCommon("uploadFile")}
          </button>
        </>
      )}
    >
      {open && (
        <form className="staff-policy-upload" onSubmit={submit}>
          <label htmlFor={inputId}>{tCommon("file")}</label>
          <input
            id={inputId}
            ref={fileInput}
            type="file"
            accept=".png,.jpg,.jpeg,image/png,image/jpeg"
            disabled={pending}
            onChange={event => { setFile(event.target.files?.[0] ?? null); setError(""); }}
          />
          <p>PNG {t("or")} JPEG · {t("upTo")} 10 MiB</p>
          {error && <p role="alert">{error}</p>}
          {pending && <p role="status">{t("publishingCover")}</p>}
          <div className="staff-policy-actions">
            <button type="submit" className="staff-primary-button" disabled={!file || pending}>
              {t("publishCover")}
            </button>
            <button type="button" disabled={pending} onClick={() => { setOpen(false); setFile(null); }}>
              {tCommon("cancel")}
            </button>
          </div>
        </form>
      )}
      {saved && !open && <p className="staff-policy-saved" role="status">{saved}</p>}
      {!open && error && <p role="alert">{error}</p>}
    </StaffTournamentCoverPanel>
  );
}
