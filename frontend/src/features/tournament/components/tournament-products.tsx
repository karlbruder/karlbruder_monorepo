import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { captureSessionScope } from "@/lib/session-scope";
import { useLanguage } from "@/hooks/use-language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { addTournamentProducts, changeOfferingCapacity, changeProductPrice, deactivateProduct, editProduct, formatProductPrice, normalizedDraft, validProductDraft, type OfferingSelection, type StaffProduct } from "@/features/tournament/api/staff-products";
import { useStaffProducts } from "@/features/tournament/hooks/use-staff-products";
import { StaffTournamentError } from "@/features/tournament/api/staff-tournaments";
import { TournamentProductSelection } from "@/features/tournament/components/tournament-product-selection";

const emptySelection = (): OfferingSelection => ({ existing_product_ids: [], new_products: [] });
function message(error: unknown, t: TFunction<"staffTournament">) {
  if (error instanceof StaffTournamentError && (error.status === 401 || error.status === 403)) return t("accessDeniedStaff");
  if (error instanceof StaffTournamentError && error.status === 409) return t("productChangedOrAlreadyOffered");
  return t("couldNotSaveKeepChanges");
}

export function TournamentProducts({ userId, tournamentId }: { userId: string; tournamentId: string }) {
  const { t } = useTranslation("staffTournament");
  const { t: tCommon } = useTranslation("common");
  const client = useQueryClient();
  const offered = useStaffProducts(userId, tournamentId);
  const catalog = useStaffProducts(userId);
  const [adding, setAdding] = useState(false);
  const [draftSelection, setSelection] = useState<OfferingSelection>(emptySelection);
  const selection = {
    ...draftSelection,
    existing_product_ids: draftSelection.existing_product_ids.filter(id => !offered.data?.some(product => product.id === id)),
  };
  const [error, setError] = useState<unknown>(null);
  const [invalid, setInvalid] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  async function refresh() {
    await client.invalidateQueries({ queryKey: ["staff-products"] });
  }
  async function add(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    if ((!selection.existing_product_ids.length && !selection.new_products.length) || selection.new_products.some(draft => !validProductDraft(draft))) { setInvalid(true); return; }
    const scope = captureSessionScope();
    setInvalid(false); setError(null); setSaved(false); inFlight.current = true; setPending(true);
    try {
      await addTournamentProducts(userId, tournamentId, { ...selection, new_products: selection.new_products.map(normalizedDraft) });
      if (!scope.isCurrent()) return;
      setSelection(emptySelection()); setAdding(false); setSaved(true);
      await refresh();
    } catch (caught) { if (scope.isCurrent()) setError(caught); } finally { inFlight.current = false; setPending(false); }
  }
  return <section className="review-card tournament-products staff-bracket-documents" aria-labelledby="tournament-products-title">
    <h2 id="tournament-products-title">{t("registrationProducts")}</h2>
    {offered.isLoading && <p role="status">{t("loadingProducts")}</p>}
    {offered.isError && <p role="alert">{t("couldNotLoadProducts")} <button type="button" onClick={() => void offered.refetch()}>{tCommon("retry")}</button></p>}
    {offered.data && <>
      {offered.data.length === 0 && <p>{t("noProductsOffered")}</p>}
      {offered.data.map(product => <ProductChange key={product.id} product={product} userId={userId} tournamentId={tournamentId} onSaved={refresh} />)}
      {!adding && <button type="button" onClick={() => { setAdding(true); setSaved(false); }}>{t("addProduct")}</button>}
      {saved && <p role="status">{t("productsAdded")}</p>}
      {adding && <form onSubmit={add}>
        {catalog.isLoading && <p role="status">{t("loadingAvailableProducts")}</p>}
        {catalog.isError && <p role="alert">{t("couldNotLoadAvailableProducts")} <button type="button" onClick={() => void catalog.refetch()}>{tCommon("retry")}</button></p>}
        <TournamentProductSelection products={catalog.data ?? []} excludeIds={offered.data.map(product => product.id)} selection={selection} onChange={setSelection} />
        {invalid && <p role="alert">{t("selectProductOrValidDetails")}</p>}
        {error != null && <p role="alert">{message(error, t)} {error instanceof StaffTournamentError && (error.status === 404 || error.status === 409) && <button type="button" onClick={() => void refresh()}>{t("refreshProducts")}</button>}</p>}
        <div className="tournament-product-actions"><button className="staff-primary-button" disabled={pending}>{pending ? t("saving") : t("addToTournament")}</button><button type="button" disabled={pending} onClick={() => { setAdding(false); setError(null); setInvalid(false); }}>{tCommon("cancel")}</button></div>
      </form>}
    </>}
  </section>;
}

type Change = "details" | "price" | "deactivate";
function ProductChange({ product, userId, tournamentId, onSaved }: { product: StaffProduct; userId: string; tournamentId: string; onSaved: () => Promise<void> }) {
  const { t } = useTranslation("staffTournament");
  const { t: tCommon } = useTranslation("common");
  const { t: tRegistration } = useTranslation("registration");
  const { locale } = useLanguage();
  const offering = product.tournaments.find(event => String(event.id) === tournamentId);
  const [action, setAction] = useState<Change | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [name, setName] = useState(product.name);
  const [description, setDescription] = useState(product.description);
  const [amount, setAmount] = useState(String(product.amount ?? ""));
  const [error, setError] = useState<unknown>(null);
  const [invalid, setInvalid] = useState(false);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [capacityChange, setCapacityChange] = useState(false);
  const inFlight = useRef(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const priceInput = useRef<HTMLInputElement>(null);
  const productHeading = useRef<HTMLHeadingElement>(null);
  const previousAction = useRef<Change | null>(null);
  useEffect(() => {
    if (confirming) reviewHeading.current?.focus();
    else if (action === "details") nameInput.current?.focus();
    else if (action === "price") priceInput.current?.focus();
    else if (!action && previousAction.current) productHeading.current?.focus();
    previousAction.current = action;
  }, [action, confirming]);
  function begin(next: Change) { setName(product.name); setDescription(product.description); setAmount(String(product.amount ?? "")); setAction(next); setConfirming(next === "deactivate"); setError(null); setSaved(false); setInvalid(false); }
  function review(event: FormEvent) {
    event.preventDefault();
    if (!validProductDraft({ name, description, amount: action === "price" ? amount : "0" })) { setInvalid(true); return; }
    setInvalid(false); setConfirming(true);
  }
  async function confirm() {
    if (!action || inFlight.current) return;
    const scope = captureSessionScope();
    inFlight.current = true; setPending(true); setError(null);
    try {
      if (action === "details") await editProduct(userId, product.id, { name: name.trim(), description: description.trim() });
      if (action === "price") await changeProductPrice(userId, product.id, amount.trim().replace(",", "."));
      if (action === "deactivate") await deactivateProduct(userId, product.id);
      if (!scope.isCurrent()) return;
      setAction(null); setConfirming(false); setSaved(true); await onSaved();
    } catch (caught) { if (scope.isCurrent()) setError(caught); } finally { inFlight.current = false; setPending(false); }
  }
  async function saveCapacity() {
    if (inFlight.current) return;
    inFlight.current = true; setPending(true); setError(null);
    try {
      if (!offering?.offering_id) return;
      await changeOfferingCapacity(userId, tournamentId, offering.offering_id, !(offering.consumes_capacity ?? true));
      setCapacityChange(false); setSaved(true); await onSaved();
    } catch (caught) { setError(caught); } finally { inFlight.current = false; setPending(false); }
  }
  return <article className="tournament-product">
    <h3 ref={productHeading} tabIndex={-1}>{product.name} · {formatProductPrice(product.amount, locale, tCommon("priceUnavailable"))} {product.is_active ? "" : t("inactive")}</h3>
    <p>{t("competitorCapacity")}: {(offering?.consumes_capacity ?? true) ? t("occupiesSeat") : t("doesNotOccupySeat")}</p>
    {offering?.capacity_editable && !capacityChange && <button type="button" onClick={() => setCapacityChange(true)}>{t("changeCapacitySetting")}</button>}
    {capacityChange && <div><p>{t("capacitySettingHelp")}</p>{error != null && <p role="alert">{message(error, t)}</p>}<button type="button" disabled={pending} onClick={() => void saveCapacity()}>{tRegistration("confirmChange")}</button> <button type="button" disabled={pending} onClick={() => setCapacityChange(false)}>{tCommon("cancel")}</button></div>}
    <p>{product.description}</p><p>{t("offeredIn")}: {product.tournaments.map(event => event.name).join(", ")}</p>
    {product.is_active && !action && <div className="tournament-product-actions"><button type="button" onClick={() => begin("details")}>{t("editDetails")}</button><button type="button" onClick={() => begin("price")}>{t("changePrice")}</button><button type="button" onClick={() => begin("deactivate")}>{t("deactivate")}</button></div>}
    {saved && <p role="status">{t("productUpdated")}</p>}
    {action && !confirming && <form onSubmit={review}>
      {action === "details" && <><label>{t("productName")}<input ref={nameInput} value={name} required maxLength={255} onChange={event => setName(event.target.value)} /></label><label>{t("benefitsDescription")}<textarea value={description} required onChange={event => setDescription(event.target.value)} /></label></>}
      {action === "price" && <label>{t("newPriceInBrl")}<input ref={priceInput} value={amount} required inputMode="decimal" onChange={event => setAmount(event.target.value)} /></label>}
      {invalid && <p role="alert">{t("enterValidProductPrice")}</p>}
      <div className="tournament-product-actions"><button className="staff-primary-button">{t("reviewChange")}</button><button type="button" onClick={() => setAction(null)}>{tCommon("cancel")}</button></div>
    </form>}
    {action && confirming && <div role="region" aria-label={t("confirmSharedChange")}>
      <h4 ref={reviewHeading} tabIndex={-1}>{t("reviewSharedChange")}</h4>
      <p>{t("sharedChangeAffectsTournaments")} {product.tournaments.map(event => event.name).join(", ")}.</p>
      <p>{t("deactivateHelp")}</p>
      {action === "details" && <p>{name} · {description}</p>}{action === "price" && <p>{t("newPrice")}: {amount}</p>}
      {error != null && <p role="alert">{message(error, t)}</p>}
      <div className="tournament-product-actions"><button className="staff-primary-button" type="button" disabled={pending} onClick={() => void confirm()}>{pending ? t("saving") : tRegistration("confirmChange")}</button><button type="button" disabled={pending} onClick={() => { if (action === "deactivate") setAction(null); else setConfirming(false); setError(null); }}>{tCommon("cancel")}</button></div>
    </div>}
  </article>;
}
