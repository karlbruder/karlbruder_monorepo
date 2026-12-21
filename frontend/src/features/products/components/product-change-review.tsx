import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { CatalogRequestError } from "@/features/products/api/staff-catalog";
import type { KnownUse } from "@/features/products/types/known-uses";
import type { RefObject } from "react";

type Change = "edit" | "price" | "deactivate" | "reactivate";

function errorMessage(error: unknown, t: TFunction<"products">) {
  if (error instanceof CatalogRequestError && (error.status === 401 || error.status === 403)) return t("forbidden");
  if (error instanceof CatalogRequestError && (error.status === 404 || error.status === 409)) return t("conflict");
  return t("saveError");
}

function UseList({ uses, t }: { uses: KnownUse[]; t: TFunction<"products"> }) {
  if (!uses.length) return <p>{t("noKnownUses")}</p>;
  return <>
    <p className="product-review-label">{t("knownUses")}</p>
    <ul className="product-known-uses">{uses.map(use => <li key={use.key}>
      {use.kindLabel} · {use.href ? <Link to={use.href}>{use.name}</Link> : use.name}
    </li>)}</ul>
  </>;
}

export function ProductChangeReview({
  headingId,
  review,
  productName,
  name,
  description,
  price,
  newPrice,
  uses,
  usesPending,
  usesFailed,
  usesReady,
  error,
  pending,
  reviewRef,
  onRetryUses,
  onRefresh,
  onConfirm,
  onCancel,
}: {
  headingId: string;
  review: Change;
  productName: string;
  name: string;
  description: string;
  price: string;
  newPrice: string;
  uses: KnownUse[] | undefined;
  usesPending: boolean;
  usesFailed: boolean;
  usesReady: boolean;
  error: unknown;
  pending: boolean;
  reviewRef: RefObject<HTMLHeadingElement | null>;
  onRetryUses: () => void;
  onRefresh: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("products");
  const stale = error instanceof CatalogRequestError && (error.status === 404 || error.status === 409);
  const reviewTitle = review === "deactivate" ? t("deactivateTitle", { name: productName })
    : review === "reactivate" ? t("reactivateTitle", { name: productName }) : t("reviewTitle");
  const effect = review === "deactivate" ? t("deactivateEffect")
    : review === "reactivate" ? t("reactivateEffect", { price })
    : review === "price" ? t("priceEffect") : t("editEffect");
  const confirmLabel = review === "deactivate" ? t("confirmDeactivate")
    : review === "reactivate" ? t("confirmReactivate")
    : review === "price" ? t("confirmPrice") : t("confirmChange");

  return (
    <section className="product-review" aria-labelledby={`${headingId}-review`}>
      <h3 id={`${headingId}-review`} ref={reviewRef} tabIndex={-1}>{reviewTitle}</h3>
      {review === "edit" && <>
        <p className="product-review-label">{t("newDetails")}</p>
        <dl className="product-review-details"><div><dt>{t("name")}</dt><dd>{name.trim()}</dd></div><div><dt>{t("description")}</dt><dd>{description.trim()}</dd></div></dl>
      </>}
      {review === "price" && <>
        <p className="product-review-label">{t("priceChange")}</p>
        <dl className="product-review-details"><div><dt>{t("currentPrice")}</dt><dd>{price}</dd></div><div><dt>{t("newPrice")}</dt><dd>{newPrice}</dd></div></dl>
      </>}
      {usesPending && <p role="status">{t("usesLoading")}</p>}
      {!usesPending && usesFailed && <p role="alert">{t("usesError")} <button type="button" onClick={onRetryUses}>{t("retry")}</button></p>}
      {usesReady && uses && <UseList uses={uses} t={t} />}
      <p>{effect} {t("keepTerms")}</p>
      {error != null && <p role="alert">{errorMessage(error, t)} {stale && <button type="button" onClick={onRefresh}>{t("refresh")}</button>}</p>}
      <div className="product-catalog-actions">
        <button type="button" className={review === "deactivate" ? "staff-danger-button" : "staff-primary-button"} disabled={pending || !usesReady || stale} onClick={onConfirm}>{pending ? t("saving") : confirmLabel}</button>
        <button type="button" disabled={pending} onClick={onCancel}>{t("cancel")}</button>
      </div>
    </section>
  );
}
