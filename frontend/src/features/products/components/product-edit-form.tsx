import { useTranslation } from "react-i18next";
import type { FormEvent, RefObject } from "react";

export function ProductEditForm({
  headingId,
  name,
  description,
  invalid,
  nameRef,
  onNameChange,
  onDescriptionChange,
  onSubmit,
  onCancel,
}: {
  headingId: string;
  name: string;
  description: string;
  invalid: boolean;
  nameRef: RefObject<HTMLInputElement | null>;
  onNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("products");

  return (
    <form className="product-review" aria-labelledby={`${headingId}-edit`} onSubmit={onSubmit} noValidate>
      <h3 id={`${headingId}-edit`}>{t("edit")}</h3>
      <label>{t("name")} *<input ref={nameRef} value={name} maxLength={255} required aria-invalid={invalid && (!name.trim() || name.trim().length > 255)} onChange={event => onNameChange(event.target.value)} /></label>
      <label>{t("description")} *<textarea value={description} required aria-invalid={invalid && !description.trim()} onChange={event => onDescriptionChange(event.target.value)} /></label>
      {invalid && <p role="alert">{t("invalidDetails")}</p>}
      <div className="product-catalog-actions">
        <button className="staff-primary-button">{t("reviewChange")}</button>
        <button type="button" onClick={onCancel}>{t("cancel")}</button>
      </div>
    </form>
  );
}
