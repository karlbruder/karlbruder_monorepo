import { useId, useState } from "react";
import { StaffPolicyRow } from "@/features/tournament/staff/components/staff-policy-row";

export function DraftDocumentRow({
  label,
  file,
  accept,
  hint,
  emptyLabel,
  actionLabel,
  replaceLabel,
  onSelect,
  onRemove,
  needsTitle = false,
  title,
  onTitleChange,
  titleLabel,
  confirmLabel,
  cancelLabel,
  fileLabel,
  removeLabel,
}: {
  label: string;
  file?: File;
  accept: string;
  hint: string;
  emptyLabel: string;
  actionLabel: string;
  replaceLabel: string;
  onSelect: (file: File | undefined) => void;
  onRemove?: () => void;
  needsTitle?: boolean;
  title?: string;
  onTitleChange?: (value: string) => void;
  titleLabel?: string;
  confirmLabel: string;
  cancelLabel: string;
  fileLabel: string;
  removeLabel: string;
}) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [draftFile, setDraftFile] = useState<File | undefined>();

  function closeForm() {
    setOpen(false);
    setDraftFile(undefined);
  }

  return (
    <StaffPolicyRow
      label={label}
      summary={<p>{file ? file.name : emptyLabel}</p>}
      actions={(
        <>
          {file && onRemove && (
            <button type="button" className="staff-document-danger" onClick={onRemove}>
              {removeLabel}
            </button>
          )}
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${inputId}-form`}
            onClick={() => open ? closeForm() : setOpen(true)}
          >
            {file ? replaceLabel : actionLabel}
          </button>
        </>
      )}
    >
      {open && (
        <div
          id={`${inputId}-form`}
          className="staff-policy-upload"
        >
          {needsTitle && (
            <>
              <label htmlFor={`${inputId}-document-title`}>{titleLabel}</label>
              <input
                id={`${inputId}-document-title`}
                type="text"
                required
                maxLength={200}
                value={title}
                onChange={event => onTitleChange?.(event.target.value)}
              />
            </>
          )}
          <label htmlFor={inputId}>{fileLabel}</label>
          <input
            id={inputId}
            type="file"
            accept={accept}
            onChange={event => setDraftFile(event.target.files?.[0])}
          />
          <p>{hint}</p>
          <div className="staff-policy-actions">
            <button
              type="button"
              className="staff-primary-button"
              disabled={!draftFile || (needsTitle && !title?.trim())}
              onClick={() => {
                if (!draftFile || (needsTitle && !title?.trim())) return;
                onSelect(draftFile);
                closeForm();
              }}
            >
              {confirmLabel}
            </button>
            <button type="button" onClick={closeForm}>{cancelLabel}</button>
          </div>
        </div>
      )}
    </StaffPolicyRow>
  );
}
