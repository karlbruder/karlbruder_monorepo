import { useProductPriceHistory } from "@/features/products/api/staff-catalog";
import { catalogCopy } from "@/features/products/utils/catalog-copy";
import type { AppLanguage } from "@/utils/app-copy";
import { formatBrlAmount } from "@/utils/brl-amount";

type Props = { userId: string; productId: number; productName: string; language: AppLanguage };

export function ProductPriceHistory({ userId, productId, productName, language }: Props) {
  const labels = catalogCopy(language);
  const history = useProductPriceHistory(userId, productId, true);
  const dates = new Intl.DateTimeFormat(language === "en" ? "en-US" : "pt-BR", { dateStyle: "medium" });
  return <div className="product-price-history">
    {history.isPending && <p role="status">{labels.priceLoading}</p>}
    {history.isError && <p role="alert">{labels.priceError} <button type="button" onClick={() => void history.refetch()}>{labels.retry}</button></p>}
    {history.data && <>
      <div className="product-price-table" role="region" aria-label={`${labels.priceHistory} · ${productName}`} tabIndex={0}>
        <table>
          <thead><tr><th scope="col">{labels.amount}</th><th scope="col">{labels.createdAt}</th><th scope="col">{labels.status}</th></tr></thead>
          <tbody>{history.data.map(price => <tr key={price.id}>
            <td>{formatBrlAmount(price.amount, language)}</td>
            <td>{dates.format(new Date(price.created_at))}</td>
            <td>{price.is_current ? labels.current : labels.previous}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="product-catalog-note">{labels.priceRecordsNote}</p>
    </>}
  </div>;
}
