import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { EditDialog } from "@/components/edit-dialog";
import { MatchScoring, type MatchScoringProps } from "@/features/brackets/components/match-scoring";

export function MatchDetail({
  close, busy, penaltyBusy = false, ...scoring
}: Omit<MatchScoringProps, "unsavedRef"> & { close: () => void }) {
  const { t: tr } = useTranslation("competition");
  const unsaved = useRef(false);
  const pending = busy || penaltyBusy;
  const requestClose = () => {
    if (pending) return;
    if (unsaved.current && !window.confirm(tr("thereAreUnsavedChangesCloseAnyway"))) return;
    close();
  };
  return (
    <EditDialog title={tr("matchDetails")} closeLabel={tr("closeMatchDetails")} busy={pending} onClose={requestClose}>
      <MatchScoring {...scoring} busy={busy} penaltyBusy={penaltyBusy} unsavedRef={unsaved} />
    </EditDialog>
  );
}
