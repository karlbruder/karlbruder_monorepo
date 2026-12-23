import { useTranslation } from "react-i18next";
import { useProductPriceHistory } from "@/features/products/hooks/use-catalog-products";
import { formatBrlAmount } from "@/utils/brl-amount";
import { useLanguage } from "@/hooks/use-language";

type Props = { userId: string; productId: number; productName: string };

export function ProductPriceHistory({ userId, productId, productName }: Props) {
  const { t } = useTranslation("products");
  const { t: tCommon } = useTranslation("common");
  const { locale } = useLanguage();
  const history = useProductPriceHistory(userId, productId, true);
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  return <div className="product-price-history">
    {history.isPending && <p role="status">{t("priceLoading")}</p>}
    {history.isError && <p role="alert">{t("priceError")} <button type="button" onClick={() => void history.refetch()}>{t("retry")}</button></p>}
    {history.data && <>
      <div className="product-price-table" role="region" aria-label={`${t("priceHistory")} · ${productName}`} tabIndex={0}>
        <table>
          <thead><tr><th scope="col">{t("amount")}</th><th scope="col">{t("createdAt")}</th><th scope="col">{t("status")}</th></tr></thead>
          <tbody>{history.data.map(price => <tr key={price.id}>
            <td>{formatBrlAmount(price.amount, locale, tCommon("priceUnavailable"))}</td>
            <td>{dates.format(new Date(price.created_at))}</td>
            <td>{price.is_current ? t("current") : t("previous")}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="product-catalog-note">{t("priceRecordsNote")}</p>
    </>}
  </div>;
}
