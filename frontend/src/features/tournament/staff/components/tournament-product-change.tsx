import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { captureSessionScope } from "@/lib/session-scope";
import { useLanguage } from "@/hooks/use-language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { changeOfferingCapacity, formatProductPrice, validProductDraft } from "@/features/tournament/staff/api/staff-products";
import { StaffTournamentError } from "@/features/tournament/staff/api/staff-tournaments";
import { normalizeBrlAmount } from "@/utils/brl-amount";
import type { StaffProduct } from "@/features/tournament/api/schemas";

type Change = "details" | "price" | "deactivate";

export type CatalogProductActions = {
  editProduct: (productId: number, details: { name: string; description: string }) => Promise<unknown>;
  addProductPrice: (productId: number, amount: string) => Promise<unknown>;
  deactivateProduct: (productId: number) => Promise<unknown>;
};

function requestStatus(error: unknown) {
  return error && typeof error === "object" && "status" in error && typeof error.status === "number"
    ? error.status
    : null;
}

function message(error: unknown, t: TFunction<"staffTournament">) {
  const status = requestStatus(error);
  if (status === 401 || status === 403) return t("accessDeniedStaff");
  if (error instanceof StaffTournamentError && error.status === 409) return t("productChangedOrAlreadyOffered");
  if (status === 409) return t("productChangedOrAlreadyOffered");
  return t("couldNotSaveKeepChanges");
}

export function TournamentProductChange({
  product,
  userId,
  tournamentId,
  catalogActions,
  onSaved,
}: {
  product: StaffProduct;
  userId: string;
  tournamentId: string;
  catalogActions: CatalogProductActions;
  onSaved: () => Promise<void>;
}) {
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
      if (action === "details") await catalogActions.editProduct(product.id, { name: name.trim(), description: description.trim() });
      if (action === "price") await catalogActions.addProductPrice(product.id, normalizeBrlAmount(amount));
      if (action === "deactivate") await catalogActions.deactivateProduct(product.id);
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
