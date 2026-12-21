import { useTranslation } from "react-i18next";
import type { FormEvent, RefObject } from "react";

export function ProductPriceForm({
  headingId,
  amount,
  priceProblem,
  amountRef,
  onAmountChange,
  onSubmit,
  onCancel,
}: {
  headingId: string;
  amount: string;
  priceProblem: "invalid" | "same" | null;
  amountRef: RefObject<HTMLInputElement | null>;
  onAmountChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("products");

  return (
    <form className="product-review" aria-labelledby={`${headingId}-price`} onSubmit={onSubmit} noValidate>
      <h3 id={`${headingId}-price`}>{t("changePrice")}</h3>
      <label>{t("newPriceField")} *<input ref={amountRef} value={amount} inputMode="decimal" required aria-invalid={priceProblem != null} onChange={event => onAmountChange(event.target.value)} /></label>
      {priceProblem && <p role="alert">{priceProblem === "same" ? t("samePrice") : t("invalidPrice")}</p>}
      <div className="product-catalog-actions">
        <button className="staff-primary-button">{t("reviewChange")}</button>
        <button type="button" onClick={onCancel}>{t("cancel")}</button>
      </div>
    </form>
  );
}
