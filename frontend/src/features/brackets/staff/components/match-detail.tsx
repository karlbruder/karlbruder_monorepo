import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { MatchScoring, type MatchScoringProps } from "@/features/brackets/staff/components/match-scoring";

export function MatchDetail({
  close, busy, penaltyBusy = false, ...scoring
}: Omit<MatchScoringProps, "unsavedRef" | "onBack"> & { close: () => void }) {
  const { t: tr } = useTranslation("bracket");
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
      <MatchScoring {...scoring} busy={busy} penaltyBusy={penaltyBusy} unsavedRef={unsaved} onBack={requestClose} />
    </section>
  );
}
