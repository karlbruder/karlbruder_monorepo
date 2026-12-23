import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import "@/components/toast.css";

type ToastPosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";

export function Toast({ message, variant, position = "top-center", onDismiss, dismissLabel, action }: {
  message: ReactNode;
  variant: "success" | "error";
  position?: ToastPosition;
  onDismiss: () => void;
  dismissLabel: string;
  action?: ReactNode;
}) {
  return createPortal(
    <div role={variant === "error" ? "alert" : "status"} className={`toast toast-${variant} toast-${position}`}>
      <span aria-hidden="true" className="toast-icon">{variant === "success" ? "✓" : "!"}</span>
      <div className="toast-content">{message}{action && <> {action}</>}</div>
      <button type="button" className="toast-dismiss" onClick={onDismiss} aria-label={dismissLabel}>×</button>
    </div>,
    document.body,
  );
}
