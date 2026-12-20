import { useTranslation } from "react-i18next";
import { type AppLanguage } from "@/lib/i18n";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { catalogProductsKey, useCatalogProducts, type CatalogProduct } from "@/features/products/api/staff-catalog";
import { ProductCard } from "@/features/products/components/product-card";
import { ProductCreateForm } from "@/features/products/components/product-create-form";
import type { KnownUsesSource } from "@/features/products/types/known-uses";
import "@/features/products/components/product-catalog.css";

type Props = {
  userId: string;
  language: AppLanguage;
  knownUses: KnownUsesSource;
  /** Lets the composing screen refresh data that depends on products, such as known uses. */
  onChanged: () => Promise<void>;
};

const searchable = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function matches(product: CatalogProduct, term: string) {
  return !term || searchable(`${product.name} ${product.description}`).includes(term);
}

export function ProductCatalog({ userId, language, knownUses, onChanged }: Props) {
  const { t } = useTranslation("products", { lng: language });
  const client = useQueryClient();
  const products = useCatalogProducts(userId);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState(false);
  const term = searchable(search.trim());
  const shown = (products.data ?? []).filter(product => matches(product, term));

  async function refresh() {
    await Promise.all([client.invalidateQueries({ queryKey: catalogProductsKey }), onChanged()]);
  }

  return <section className="product-catalog" aria-labelledby="product-catalog-title">
    <div className="staff-page-heading">
      <h1 id="product-catalog-title">{t("title")}</h1>
      {!creating && <button type="button" className="staff-primary-button" onClick={() => { setCreating(true); setCreated(false); }}>{t("create")}</button>}
    </div>
    <p className="product-catalog-intro">{t("intro")}</p>
    {created && <p role="status">{t("created")}</p>}
    {creating && <ProductCreateForm userId={userId} language={language}
      onCancel={() => setCreating(false)}
      onCreated={async () => { setCreating(false); setCreated(true); await refresh(); }} />}
    <div className="product-catalog-panel">
      <label>{t("search")}<input type="search" value={search} placeholder={t("searchPlaceholder")} onChange={event => setSearch(event.target.value)} /></label>
      <p className="product-catalog-note">{t("searchHint")}</p>
    </div>
    {products.isPending && <p role="status">{t("loading")}</p>}
    {products.isError && <p role="alert">{t("loadError")} <button type="button" onClick={() => void products.refetch()}>{t("retry")}</button></p>}
    {products.data && (shown.length === 0
      ? <div className="operational-empty"><p>{products.data.length === 0 ? t("empty") : t("noMatches")}</p></div>
      : <ul className="product-catalog-list">{shown.map(product =>
          <ProductCard key={product.id} product={product} userId={userId} language={language} knownUses={knownUses} onChanged={refresh} />)}
        </ul>)}
  </section>;
}
