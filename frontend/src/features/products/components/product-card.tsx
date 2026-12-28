import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLanguage } from "@/hooks/use-language";
import { addProductPrice, deactivateProduct, editProduct, reactivateProduct } from "@/features/products/api/staff-catalog";
import { ProductChangeReview } from "@/features/products/components/product-change-review";
import { ProductEditForm } from "@/features/products/components/product-edit-form";
import { ProductPriceForm } from "@/features/products/components/product-price-form";
import { ProductPriceHistory } from "@/features/products/components/product-price-history";
import type { KnownUsesSource } from "@/features/products/types/known-uses";
import { captureSessionScope } from "@/lib/session-scope";
import { formatBrlAmount, isValidBrlAmount, normalizeBrlAmount } from "@/utils/brl-amount";
import type { CatalogProduct } from "@/features/products/api/schemas";

type Change = "edit" | "price" | "deactivate" | "reactivate";
type Props = {
  product: CatalogProduct;
  userId: string;
  knownUses: KnownUsesSource;
  onChanged: () => Promise<void>;
};

export function ProductCard({ product, userId, knownUses, onChanged }: Props) {
  const { t } = useTranslation("products");
  const { language, locale } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [review, setReview] = useState<Change | null>(null);
  const [name, setName] = useState(product.name);
  const [description, setDescription] = useState(product.description);
  const [invalid, setInvalid] = useState(false);
  const [pricing, setPricing] = useState(false);
  const [amount, setAmount] = useState("");
  const [priceProblem, setPriceProblem] = useState<"invalid" | "same" | null>(null);
  const [usesPending, setUsesPending] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const inFlight = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const reviewRef = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const restoreFocus = useRef(false);
  const uses = knownUses.uses ? knownUses.uses.get(product.id) ?? [] : undefined;
  const headingId = `product-${product.id}-name`;

  useEffect(() => {
    if (review) reviewRef.current?.focus();
    else if (editing) nameRef.current?.focus();
    else if (pricing) amountRef.current?.focus();
    else if (restoreFocus.current) headingRef.current?.focus();
    restoreFocus.current = false;
  }, [editing, pricing, review]);

  function close() {
    restoreFocus.current = true;
    setEditing(false); setPricing(false); setReview(null); setError(null); setInvalid(false); setPriceProblem(null);
  }

  async function openReview(change: Change) {
    setReview(change); setEditing(false); setPricing(false); setError(null); setSaved(false); setUsesPending(true);
    try { await knownUses.reload(); } finally { setUsesPending(false); }
  }

  function startEdit() {
    setName(product.name); setDescription(product.description);
    setEditing(true); setReview(null); setInvalid(false); setError(null); setSaved(false);
  }

  function startPrice() {
    // Typed the way staff write it, so a current price of "100.00" starts as "100,00" in Portuguese.
    setAmount(product.amount == null ? "" : Number(product.amount).toFixed(2).replace(".", language === "en" ? "." : ","));
    setPricing(true); setEditing(false); setReview(null); setPriceProblem(null); setError(null); setSaved(false);
  }

  function submitPrice(event: FormEvent) {
    event.preventDefault();
    const problem = !isValidBrlAmount(amount) ? "invalid"
      : product.amount != null && Number(normalizeBrlAmount(amount)) === Number(product.amount) ? "same" : null;
    setPriceProblem(problem);
    if (!problem) void openReview("price");
  }

  function submitEdit(event: FormEvent) {
    event.preventDefault();
    const valid = !!name.trim() && name.trim().length <= 255 && !!description.trim();
    setInvalid(!valid);
    if (valid) void openReview("edit");
  }

  async function confirm() {
    if (!review || inFlight.current) return;
    const scope = captureSessionScope();
    inFlight.current = true; setPending(true); setError(null);
    try {
      if (review === "edit") await editProduct(userId, product.id, { name: name.trim(), description: description.trim() });
      if (review === "price") await addProductPrice(userId, product.id, normalizeBrlAmount(amount));
      if (review === "deactivate") await deactivateProduct(userId, product.id);
      if (review === "reactivate") await reactivateProduct(userId, product.id);
      if (!scope.isCurrent()) return;
      close(); setSaved(true);
      await onChanged();
    } catch (caught) {
      if (scope.isCurrent()) setError(caught);
    } finally {
      inFlight.current = false; setPending(false);
    }
  }

  async function refresh() {
    close();
    await onChanged();
  }

  const usesReady = !usesPending && !knownUses.failed && uses !== undefined;
  const { t: tCommon } = useTranslation("common");
  const price = formatBrlAmount(product.amount, locale, tCommon("priceUnavailable"));
  const newPrice = formatBrlAmount(normalizeBrlAmount(amount), locale, tCommon("priceUnavailable"));
  const useSummary = uses === undefined ? (knownUses.failed ? t("usesUnavailable") : t("usesLoading"))
    : uses.length ? `${t("usedIn")}: ${uses.map(use => use.name).join(", ")}` : t("noUses");

  return <li className="product-catalog-card" aria-labelledby={headingId}>
    <div className="product-card-heading">
      <h2 id={headingId} ref={headingRef} tabIndex={-1}>{product.name}</h2>
      <span className={`product-status ${product.is_active ? "active" : "inactive"}`}>{product.is_active ? t("active") : t("inactive")}</span>
    </div>
    <p className="product-card-price">{price}</p>
    <p className="product-card-description">{product.description}</p>
    <p className="product-catalog-note">{useSummary}</p>
    {saved && <p role="status">{t("saved")}</p>}

    {!editing && !pricing && !review && <div className="product-catalog-actions">
      {product.is_active
        ? <><button type="button" onClick={startEdit}>{t("edit")}</button><button type="button" onClick={startPrice}>{t("changePrice")}</button><button type="button" className="staff-danger-button" onClick={() => void openReview("deactivate")}>{t("deactivate")}</button></>
        : <><button type="button" onClick={() => void openReview("reactivate")}>{t("reactivate")}</button><span className="product-catalog-note">{t("reactivateToEdit")}</span></>}
      <button type="button" aria-expanded={showHistory} onClick={() => setShowHistory(open => !open)}>{showHistory ? t("hidePriceHistory") : t("priceHistory")}</button>
    </div>}
    {showHistory && !editing && !pricing && !review && <ProductPriceHistory userId={userId} productId={product.id} productName={product.name} />}

    {editing && <ProductEditForm headingId={headingId} name={name} description={description} invalid={invalid} nameRef={nameRef} onNameChange={setName} onDescriptionChange={setDescription} onSubmit={submitEdit} onCancel={close} />}
    {pricing && <ProductPriceForm headingId={headingId} amount={amount} priceProblem={priceProblem} amountRef={amountRef} onAmountChange={setAmount} onSubmit={submitPrice} onCancel={close} />}
    {review && <ProductChangeReview headingId={headingId} review={review} productName={product.name} name={name} description={description} price={price} newPrice={newPrice} uses={uses} usesPending={usesPending} usesFailed={knownUses.failed} usesReady={usesReady} error={error} pending={pending} reviewRef={reviewRef} onRetryUses={() => void openReview(review)} onRefresh={() => void refresh()} onConfirm={() => void confirm()} onCancel={close} />}
  </li>;
}
