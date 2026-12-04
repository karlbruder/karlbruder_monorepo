import { useEffect, useId, useRef, type ReactNode } from "react";
import "@/components/edit-dialog.css";

export function EditDialog({ title, closeLabel, busy = false, onClose, children }: {
  title: string; closeLabel: string; busy?: boolean; onClose: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current!;
    const trigger = document.activeElement;
    element.showModal();
    heading.current?.focus();
    return () => {
      element.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);
  return <dialog ref={dialog} className="edit-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <header className="edit-dialog-header">
      <h2 ref={heading} tabIndex={-1} id={titleId}>{title}</h2>
      <button type="button" aria-label={closeLabel} disabled={busy} onClick={onClose}>×</button>
    </header>
    {children}
  </dialog>;
}
