import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { addProductPrice, CatalogRequestError, deactivateProduct, editProduct, reactivateProduct, type CatalogProduct } from "@/features/products/api/staff-catalog";
import { ProductPriceHistory } from "@/features/products/components/product-price-history";
import type { KnownUse, KnownUsesSource } from "@/features/products/types/known-uses";
import { catalogCopy, type CatalogCopy } from "@/features/products/utils/catalog-copy";
import { captureSessionScope } from "@/lib/session-scope";
import type { AppLanguage } from "@/utils/app-copy";
import { formatBrlAmount, isValidBrlAmount, normalizeBrlAmount } from "@/utils/brl-amount";

type Change = "edit" | "price" | "deactivate" | "reactivate";
type Props = {
  product: CatalogProduct;
  userId: string;
  language: AppLanguage;
  knownUses: KnownUsesSource;
  onChanged: () => Promise<void>;
};

function errorMessage(error: unknown, labels: CatalogCopy) {
  if (error instanceof CatalogRequestError && (error.status === 401 || error.status === 403)) return labels.forbidden;
  if (error instanceof CatalogRequestError && (error.status === 404 || error.status === 409)) return labels.conflict;
  return labels.saveError;
}

function UseList({ uses, labels }: { uses: KnownUse[]; labels: CatalogCopy }) {
  if (!uses.length) return <p>{labels.noKnownUses}</p>;
  return <>
    <p className="product-review-label">{labels.knownUses}</p>
    <ul className="product-known-uses">{uses.map(use => <li key={use.key}>
      {use.kindLabel} · {use.href ? <Link to={use.href}>{use.name}</Link> : use.name}
    </li>)}</ul>
  </>;
}

export function ProductCard({ product, userId, language, knownUses, onChanged }: Props) {
  const labels = catalogCopy(language);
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

  const stale = error instanceof CatalogRequestError && (error.status === 404 || error.status === 409);
  const usesReady = !usesPending && !knownUses.failed && uses !== undefined;
  const price = formatBrlAmount(product.amount, language);
  const reviewTitle = review === "deactivate" ? labels.deactivateTitle(product.name)
    : review === "reactivate" ? labels.reactivateTitle(product.name) : labels.reviewTitle;
  const newPrice = formatBrlAmount(normalizeBrlAmount(amount), language);
  const effect = review === "deactivate" ? labels.deactivateEffect
    : review === "reactivate" ? labels.reactivateEffect(price)
    : review === "price" ? labels.priceEffect : labels.editEffect;
  const confirmLabel = review === "deactivate" ? labels.confirmDeactivate
    : review === "reactivate" ? labels.confirmReactivate
    : review === "price" ? labels.confirmPrice : labels.confirmChange;
  const useSummary = uses === undefined ? (knownUses.failed ? labels.usesUnavailable : labels.usesLoading)
    : uses.length ? `${labels.usedIn}: ${uses.map(use => use.name).join(", ")}` : labels.noUses;

  return <li className="product-catalog-card" aria-labelledby={headingId}>
    <div className="product-card-heading">
      <h2 id={headingId} ref={headingRef} tabIndex={-1}>{product.name}</h2>
      <span className={`product-status ${product.is_active ? "active" : "inactive"}`}>{product.is_active ? labels.active : labels.inactive}</span>
    </div>
    <p className="product-card-price">{price}</p>
    <p className="product-card-description">{product.description}</p>
    <p className="product-catalog-note">{useSummary}</p>
    {saved && <p role="status">{labels.saved}</p>}

    {!editing && !pricing && !review && <div className="product-catalog-actions">
      {product.is_active
        ? <><button type="button" onClick={startEdit}>{labels.edit}</button><button type="button" onClick={startPrice}>{labels.changePrice}</button><button type="button" className="staff-danger-button" onClick={() => void openReview("deactivate")}>{labels.deactivate}</button></>
        : <><button type="button" onClick={() => void openReview("reactivate")}>{labels.reactivate}</button><span className="product-catalog-note">{labels.reactivateToEdit}</span></>}
      <button type="button" aria-expanded={showHistory} onClick={() => setShowHistory(open => !open)}>{showHistory ? labels.hidePriceHistory : labels.priceHistory}</button>
    </div>}
    {showHistory && !editing && !pricing && !review && <ProductPriceHistory userId={userId} productId={product.id} productName={product.name} language={language} />}

    {editing && <form className="product-review" aria-labelledby={`${headingId}-edit`} onSubmit={submitEdit} noValidate>
      <h3 id={`${headingId}-edit`}>{labels.edit}</h3>
      <label>{labels.name} *<input ref={nameRef} value={name} maxLength={255} required aria-invalid={invalid && (!name.trim() || name.trim().length > 255)} onChange={event => setName(event.target.value)} /></label>
      <label>{labels.description} *<textarea value={description} required aria-invalid={invalid && !description.trim()} onChange={event => setDescription(event.target.value)} /></label>
      {invalid && <p role="alert">{labels.invalidDetails}</p>}
      <div className="product-catalog-actions">
        <button className="staff-primary-button">{labels.reviewChange}</button>
        <button type="button" onClick={close}>{labels.cancel}</button>
      </div>
    </form>}

    {pricing && <form className="product-review" aria-labelledby={`${headingId}-price`} onSubmit={submitPrice} noValidate>
      <h3 id={`${headingId}-price`}>{labels.changePrice}</h3>
      <label>{labels.newPriceField} *<input ref={amountRef} value={amount} inputMode="decimal" required aria-invalid={priceProblem != null} onChange={event => setAmount(event.target.value)} /></label>
      {priceProblem && <p role="alert">{priceProblem === "same" ? labels.samePrice : labels.invalidPrice}</p>}
      <div className="product-catalog-actions">
        <button className="staff-primary-button">{labels.reviewChange}</button>
        <button type="button" onClick={close}>{labels.cancel}</button>
      </div>
    </form>}

    {review && <section className="product-review" aria-labelledby={`${headingId}-review`}>
      <h3 id={`${headingId}-review`} ref={reviewRef} tabIndex={-1}>{reviewTitle}</h3>
      {review === "edit" && <>
        <p className="product-review-label">{labels.newDetails}</p>
        <dl className="product-review-details"><div><dt>{labels.name}</dt><dd>{name.trim()}</dd></div><div><dt>{labels.description}</dt><dd>{description.trim()}</dd></div></dl>
      </>}
      {review === "price" && <>
        <p className="product-review-label">{labels.priceChange}</p>
        <dl className="product-review-details"><div><dt>{labels.currentPrice}</dt><dd>{price}</dd></div><div><dt>{labels.newPrice}</dt><dd>{newPrice}</dd></div></dl>
      </>}
      {usesPending && <p role="status">{labels.usesLoading}</p>}
      {!usesPending && knownUses.failed && <p role="alert">{labels.usesError} <button type="button" onClick={() => void openReview(review)}>{labels.retry}</button></p>}
      {usesReady && <UseList uses={uses} labels={labels} />}
      <p>{effect} {labels.keepTerms}</p>
      {error != null && <p role="alert">{errorMessage(error, labels)} {stale && <button type="button" onClick={() => void refresh()}>{labels.refresh}</button>}</p>}
      <div className="product-catalog-actions">
        <button type="button" className={review === "deactivate" ? "staff-danger-button" : "staff-primary-button"} disabled={pending || !usesReady || stale} onClick={() => void confirm()}>{pending ? labels.saving : confirmLabel}</button>
        <button type="button" disabled={pending} onClick={close}>{labels.cancel}</button>
      </div>
    </section>}
  </li>;
}
