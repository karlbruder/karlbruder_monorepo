import { useTranslation } from "react-i18next";
import { StaffTournamentCoverPanel } from "@/features/tournament/staff/components/staff-tournament-cover-panel";

export function DraftCoverPicker({
  cover,
  coverOpen,
  coverDraft,
  onCoverChange,
  onOpenChange,
  onDraftChange,
}: {
  cover?: File;
  coverOpen: boolean;
  coverDraft?: File;
  onCoverChange: (file: File | undefined) => void;
  onOpenChange: (open: boolean) => void;
  onDraftChange: (file: File | undefined) => void;
}) {
  const { t: tStaff } = useTranslation("staffTournament");
  const { t: tCommon } = useTranslation("common");

  return (
    <StaffTournamentCoverPanel
      className="review-card staff-tournament-documents staff-bracket-documents"
      preview={<p>{cover ? cover.name : tStaff("noCoverPublished")}</p>}
      actions={(
        <>
          {cover && (
            <button type="button" className="staff-document-danger" onClick={() => onCoverChange(undefined)}>
              {tCommon("remove")}
            </button>
          )}
          <button type="button" onClick={() => { onOpenChange(!coverOpen); onDraftChange(undefined); }}>
            {cover ? tCommon("replace") : tCommon("uploadFile")}
          </button>
        </>
      )}
    >
      {coverOpen && (
        <div className="staff-policy-upload">
          <label>
            {tCommon("file")}
            <input
              type="file"
              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
              onChange={event => onDraftChange(event.target.files?.[0])}
            />
          </label>
          <p>PNG {tStaff("or")} JPEG · {tStaff("upTo")} 10 MiB</p>
          <div className="staff-policy-actions">
            <button
              type="button"
              className="staff-primary-button"
              disabled={!coverDraft}
              onClick={() => {
                if (!coverDraft) return;
                onCoverChange(coverDraft);
                onOpenChange(false);
                onDraftChange(undefined);
              }}
            >
              {tStaff("publishCover")}
            </button>
            <button type="button" onClick={() => { onOpenChange(false); onDraftChange(undefined); }}>{tCommon("cancel")}</button>
          </div>
        </div>
      )}
    </StaffTournamentCoverPanel>
  );
}
