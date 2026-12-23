import { useTranslation } from "react-i18next";
import type { RefObject } from "react";

export function StaffDocumentRenameForm({
  inputId,
  title,
  pending,
  inputRef,
  onTitleChange,
  onSubmit,
  onCancel,
}: {
  inputId: string;
  title: string;
  pending: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onTitleChange: (title: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("staffTournament");
  const { t: tCommon } = useTranslation("common");

  return (
    <form
      className="staff-policy-upload"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label htmlFor={`${inputId}-edit`}>
        {t("documentTitle")}
      </label>

      <input
        id={`${inputId}-edit`}
        ref={inputRef}
        required
        maxLength={200}
        value={title}
        disabled={pending}
        onChange={(event) => onTitleChange(event.target.value)}
      />

      <div className="staff-policy-actions">
        <button
          type="submit"
          className="staff-primary-button"
          disabled={pending || !title.trim()}
        >
          {tCommon("save")}
        </button>

        <button
          type="button"
          disabled={pending}
          onClick={onCancel}
        >
          {tCommon("cancel")}
        </button>
      </div>
    </form>
  );
}
