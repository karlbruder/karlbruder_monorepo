import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { MatchScoring, type MatchScoringProps } from "@/features/brackets/components/match-scoring";

export function MatchDetail({
  close, busy, penaltyBusy = false, ...scoring
}: Omit<MatchScoringProps, "unsavedRef"> & { close: () => void }) {
  const { t: tr } = useTranslation("competition");
  const unsaved = useRef(false);
  const pending = busy || penaltyBusy;
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!unsaved.current && !pending) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [pending]);
  const requestClose = () => {
    if (pending) return;
    if (unsaved.current && !window.confirm(tr("thereAreUnsavedChangesCloseAnyway"))) return;
    close();
  };
  return (
    <section className="bc-match-page">
      <header className="bc-row"><h2>{tr("matchDetails")}</h2><button type="button" disabled={pending} onClick={requestClose}><span aria-hidden="true">← </span>{tr("backToCompetition")}</button></header>
      <MatchScoring {...scoring} busy={busy} penaltyBusy={penaltyBusy} unsavedRef={unsaved} />
    </section>
  );
}
