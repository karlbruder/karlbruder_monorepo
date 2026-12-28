import { useTranslation } from "react-i18next";

export function StaffDocumentRemoveConfirm({
  pending,
  onConfirm,
  onCancel,
}: {
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("staffTournament");
  const { t: tCommon } = useTranslation("common");

  return (
    <div className="staff-policy-upload">
      <p>
        {t("removeDocumentConfirmation")}
      </p>

      <div className="staff-policy-actions">
        <button
          className="staff-document-danger"
          type="button"
          disabled={pending}
          onClick={onConfirm}
        >
          {t("confirmRemoval")}
        </button>

        <button
          type="button"
          disabled={pending}
          onClick={onCancel}
        >
          {tCommon("cancel")}
        </button>
      </div>
    </div>
  );
}
