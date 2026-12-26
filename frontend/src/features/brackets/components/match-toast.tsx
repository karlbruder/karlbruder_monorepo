import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { bracketErrorKey } from "@/features/brackets/utils/bracket-errors";
import type { MatchFeedback } from "@/features/brackets/types/match-feedback";
import "@/features/brackets/styles/match-toast.css";

export function MatchToast({ feedback, onDismiss, title, action }: { feedback: MatchFeedback; onDismiss: () => void; title?: string; action?: { label: string; onClick: () => void; disabled?: boolean } }) {
  const { t } = useTranslation("bracket");
  const { t: tErrors } = useTranslation("bracketErrors");
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  useEffect(() => {
    if (paused || (feedback.error && action)) return;
    const timer = window.setTimeout(onDismiss, 5000);
    return () => window.clearTimeout(timer);
  }, [feedback, onDismiss, paused, action]);
  return createPortal(
    <div className={`bc-match-toast${feedback.error ? " bc-match-toast-error" : ""}`} role={feedback.error ? "alert" : "status"} aria-atomic="true"
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false); }}>
      <span aria-hidden="true">{feedback.error ? "⚠" : "✓"}</span>
      <div className="bc-match-toast-content">{title && <strong>{title}</strong>}<p>{feedback.text}{feedback.cause ? `${feedback.text ? " " : ""}${tErrors(bracketErrorKey(feedback.cause))}` : null}</p>{action && <button className="bc-match-toast-action" type="button" disabled={action.disabled} onClick={action.onClick}>{action.label}</button>}</div>
      <button type="button" aria-label={t("dismissMatchNotice")} onClick={onDismiss}>×</button>
    </div>, document.body,
  );
}
