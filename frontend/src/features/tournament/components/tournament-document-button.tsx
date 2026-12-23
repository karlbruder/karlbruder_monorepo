import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { downloadTournamentDocument } from "@/features/tournament/api/tournament-document-download";
import { type DocumentPurpose } from "@/features/tournament/api/tournament-event";
import { useOpenFetchedBlob } from "@/hooks/use-open-fetched-blob";

export function TournamentDocumentButton({ label, children, className, tournamentId, purpose, versionId, userId }: {
  label: string;
  children?: ReactNode;
  className?: string;
  tournamentId: number;
  purpose?: DocumentPurpose;
  versionId: number;
  userId: string;
}) {
  const { t } = useTranslation("common");
  const document = useOpenFetchedBlob();

  return (
    <span className="registration-policy">
      <button type="button" className={className ?? "registration-policy-open"} aria-disabled={document.opening}
        aria-label={`${label} ${t("opensInNewTab")}`} onClick={() => void document.open(() => downloadTournamentDocument(tournamentId, purpose, versionId, userId))}>
        {children ?? <>{t("view")} {label.toLowerCase()} <span aria-hidden="true">↗</span></>}
      </button>
      {document.opening && <span className="registration-help" role="status">{t("openingDocument")}</span>}
      {document.failed && <span className="registration-field-error" role="alert">{t("couldNotOpenDocument")}</span>}
    </span>
  );
}
