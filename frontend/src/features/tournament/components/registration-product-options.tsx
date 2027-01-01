import { RegistrationNotice } from "@/features/tournament/components/registration-notice";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import "@/features/tournament/components/tournament-registration.css";
import { useLanguage } from "@/hooks/use-language";
import type { RegistrationFormErrors } from "@/features/tournament/utils/read-registration";
import type { TournamentProduct } from "@/features/tournament/api/schemas";

export function RegistrationProductOptions({
  products,
  productsState,
  selectedProductId,
  errors,
  onSelect,
  onRetry,
}: {
  products: TournamentProduct[];
  productsState: "loading" | "ready" | "error";
  selectedProductId: number | null;
  errors: RegistrationFormErrors;
  onSelect: (productId: number) => void;
  onRetry: () => void;
}) {
  const titleId = useId();
  const { t } = useTranslation("common");
  const { locale } = useLanguage();

  return (
    <details className="registration-card registration-section" open role="region" aria-labelledby={titleId}>
      <summary id={titleId} className="registration-section-title"><h2>{t("registrationType")}</h2></summary>
      {productsState === "loading" && <p role="status">{t("loadingOptions")}</p>}
      {productsState === "error" && <p role="alert">{t("couldNotLoadOptions")} <button type="button" onClick={onRetry}>{t("retry")}</button></p>}
      {productsState === "ready" && products.length === 0 && <p>{t("noRegistrationTypesAvailable")}</p>}
      {products.some(product => product.id === selectedProductId && product.consumes_capacity && product.capacity_full) && <RegistrationNotice role="status">{t("competitorSeatsFullWaitlistNotice")}</RegistrationNotice>}
      {products.map(product => <label key={product.id} className="registration-option">
        <input type="radio" aria-invalid={Boolean(errors.tournament_product_id)} name="tournament_product_id" value={product.id} checked={selectedProductId === product.id} disabled={product.price_id === null} onChange={() => onSelect(product.id)} />
        <span><strong>{product.name}</strong><br />{product.description}<br />{product.amount === null ? t("priceNotYetAvailable") : new Intl.NumberFormat(locale, { style: "currency", currency: product.currency ?? "BRL" }).format(Number(product.amount))}</span>
      </label>)}
      {errors.tournament_product_id && <p role="alert">{t("selectAvailableRegistrationType")}</p>}
    </details>
  );
}
