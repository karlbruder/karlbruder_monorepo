import { PageHeader } from "@/components/page-header";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { catalogProductsKey } from "@/features/products/api/staff-catalog";
import { useCatalogProducts } from "@/features/products/hooks/use-catalog-products";
import { ProductCard } from "@/features/products/components/product-card";
import { ProductCreateForm } from "@/features/products/components/product-create-form";
import type { KnownUsesSource } from "@/features/products/types/known-uses";
import "@/features/products/components/product-catalog.css";
import type { CatalogProduct } from "@/features/products/api/schemas";

type Props = {
  userId: string;
  knownUses: KnownUsesSource;
  /** Lets the composing screen refresh data that depends on products, such as known uses. */
  onChanged: () => Promise<void>;
};

const searchable = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function matches(product: CatalogProduct, term: string) {
  return !term || searchable(`${product.name} ${product.description}`).includes(term);
}

export function ProductCatalog({ userId, knownUses, onChanged }: Props) {
  const { t } = useTranslation("products");
  const { t: tNavigation } = useTranslation("navigation");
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
    <PageHeader eyebrow={tNavigation("administration")} title={t("title")} id="product-catalog-title" action={!creating && <button type="button" className="staff-primary-button" onClick={() => { setCreating(true); setCreated(false); }}>{t("create")}</button>}>
      <p>{t("intro")}</p>
    </PageHeader>
    {created && <p role="status">{t("created")}</p>}
    {creating && <ProductCreateForm userId={userId}
      onCancel={() => setCreating(false)}
      onCreated={async (product) => {
        await refresh();
        client.setQueryData<CatalogProduct[]>([...catalogProductsKey, userId], current => {
          const products = current ?? [];
          return products.some(item => item.id === product.id) ? products : [...products, product];
        });
        setCreating(false);
        setCreated(true);
      }} />}
    <div className="product-catalog-panel">
      <label>{t("search")}<input type="search" value={search} placeholder={t("searchPlaceholder")} onChange={event => setSearch(event.target.value)} /></label>
      <p className="product-catalog-note">{t("searchHint")}</p>
    </div>
    {products.isPending && <p role="status">{t("loading")}</p>}
    {products.isError && <p role="alert">{t("loadError")} <button type="button" onClick={() => void products.refetch()}>{t("retry")}</button></p>}
    {products.data && (shown.length === 0
      ? <div className="operational-empty"><p>{products.data.length === 0 ? t("empty") : t("noMatches")}</p></div>
      : <ul className="product-catalog-list">{shown.map(product =>
          <ProductCard key={product.id} product={product} userId={userId} knownUses={knownUses} onChanged={refresh} />)}
        </ul>)}
  </section>;
}
