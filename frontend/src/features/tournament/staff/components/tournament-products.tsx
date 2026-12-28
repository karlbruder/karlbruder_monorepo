import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { captureSessionScope } from "@/lib/session-scope";
import { useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { addTournamentProducts, normalizedDraft, validProductDraft } from "@/features/tournament/staff/api/staff-products";
import { useStaffProducts } from "@/features/tournament/staff/hooks/use-staff-products";
import { StaffTournamentError } from "@/features/tournament/staff/api/staff-tournaments";
import { TournamentProductChange, type CatalogProductActions } from "@/features/tournament/staff/components/tournament-product-change";
import { TournamentProductSelection } from "@/features/tournament/staff/components/tournament-product-selection";
import type { OfferingSelection } from "@/features/tournament/api/schemas";

const emptySelection = (): OfferingSelection => ({ existing_product_ids: [], new_products: [] });
function message(error: unknown, t: TFunction<"staffTournament">) {
  if (error instanceof StaffTournamentError && (error.status === 401 || error.status === 403)) return t("accessDeniedStaff");
  if (error instanceof StaffTournamentError && error.status === 409) return t("productChangedOrAlreadyOffered");
  return t("couldNotSaveKeepChanges");
}

export function TournamentProducts({ userId, tournamentId, catalogActions }: { userId: string; tournamentId: string; catalogActions: CatalogProductActions }) {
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
      {offered.data.map(product => <TournamentProductChange key={product.id} product={product} userId={userId} tournamentId={tournamentId} catalogActions={catalogActions} onSaved={refresh} />)}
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
