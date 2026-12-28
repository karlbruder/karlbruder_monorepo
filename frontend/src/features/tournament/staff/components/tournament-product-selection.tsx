import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { formatProductPrice } from "@/features/tournament/staff/api/staff-products";
import { useLanguage } from "@/hooks/use-language";
import type { OfferingSelection, StaffProduct } from "@/features/tournament/api/schemas";

type Props = { products: StaffProduct[]; selection: OfferingSelection; onChange: (selection: OfferingSelection) => void; excludeIds?: number[] };
export function TournamentProductSelection({ products, selection, onChange, excludeIds = [] }: Props) {
  const { t } = useTranslation("staffTournament");
  const { t: tCommon } = useTranslation("common");
  const { locale } = useLanguage();
  const [search, setSearch] = useState("");
  const lastName = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const previousCount = useRef(selection.new_products.length);
  useEffect(() => {
    if (selection.new_products.length > previousCount.current) lastName.current?.focus();
    if (selection.new_products.length < previousCount.current) addButton.current?.focus();
    previousCount.current = selection.new_products.length;
  }, [selection.new_products.length]);
  const query = search.trim().toLocaleLowerCase();
  const options = products.filter(product => {
    if (!(product.is_active || selection.existing_product_ids.includes(product.id)) || excludeIds.includes(product.id)) return false;
    if (selection.existing_product_ids.includes(product.id)) return true;
    return Boolean(query) && product.name.toLocaleLowerCase().includes(query);
  });
  return <div className="tournament-product-selection">
    <h3>{t("registrationProducts")}</h3>
    <p>{t("selectExistingOrAddProducts")}</p>
    <label>{t("searchProducts")}<input value={search} onChange={event => setSearch(event.target.value)} /></label>
    {query && options.length === 0 && <p>{t("noAvailableProducts")}</p>}
    {options.map(product => <label className="review-check" key={product.id}>
      <input type="checkbox" checked={selection.existing_product_ids.includes(product.id)} onChange={event => onChange({ ...selection, existing_product_ids: event.target.checked ? [...selection.existing_product_ids, product.id] : selection.existing_product_ids.filter(id => id !== product.id) })} />
      <span><strong>{product.name}</strong> · {formatProductPrice(product.amount, locale, tCommon("priceUnavailable"))} {!product.is_active && t("noLongerAvailable")}<br />{product.description}<br /><small>{t("offeredIn")}: {product.tournaments.map(item => item.name).join(", ") || t("noTournaments")}</small></span>
    </label>)}
    {selection.existing_product_ids.filter(id => !products.some(product => product.id === id)).map(id => <label className="review-check" key={`missing-${id}`}>
      <input type="checkbox" checked onChange={() => onChange({ ...selection, existing_product_ids: selection.existing_product_ids.filter(item => item !== id) })} />
      {t("unavailableProduct", { id })}
    </label>)}
    {selection.new_products.map((draft, index) => <fieldset key={index}>
      <legend>{t("newProduct", { index: index + 1 })}</legend>
      <label>{t("productName")}<input ref={index === selection.new_products.length - 1 ? lastName : undefined} required maxLength={255} value={draft.name} onChange={event => update(index, "name", event.target.value)} /></label>
      <label>{t("benefitsDescription")}<textarea required value={draft.description} onChange={event => update(index, "description", event.target.value)} /></label>
      <label>{t("priceInBrl")}<input required inputMode="decimal" value={draft.amount} onChange={event => update(index, "amount", event.target.value)} /></label>
      <label className="review-check"><input type="checkbox" checked={draft.consumes_capacity ?? true} onChange={event => onChange({ ...selection, new_products: selection.new_products.map((item, i) => i === index ? { ...item, consumes_capacity: event.target.checked } : item) })} />{t("occupiesCompetitorSeat")}</label>
      <button className="review-reject" type="button" onClick={() => onChange({ ...selection, new_products: selection.new_products.filter((_, i) => i !== index) })}>{t("removeProduct")}</button>
    </fieldset>)}
    <button ref={addButton} type="button" onClick={() => onChange({ ...selection, new_products: [...selection.new_products, { name: "", description: "", amount: "" }] })}>{t("addNewProduct")}</button>
  </div>;
  function update(index: number, key: "name" | "description" | "amount", value: string) {
    onChange({ ...selection, new_products: selection.new_products.map((item, i) => i === index ? { ...item, [key]: value } : item) });
  }
}
