import { apiFetch } from "@/lib/api-client";
import { useQuery } from "@tanstack/react-query";

export type CatalogProduct = {
  id: number;
  name: string;
  description: string;
  is_active: boolean;
  price_id: number | null;
  amount: string | number | null;
  currency: string | null;
};

export type PriceRecord = {
  id: number;
  amount: string | number;
  currency: string;
  is_active: boolean;
  is_current: boolean;
  created_at: string;
};

export type ProductDetails = { name: string; description: string };
export type NewProduct = ProductDetails & { amount: string };

export class CatalogRequestError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Catalog request failed: ${status}`);
    this.status = status;
  }
}

async function request<T>(userId: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(`/staff/products${path}`, {
    ...init,
    headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new CatalogRequestError(response.status);
  return response.json();
}

export const catalogProductsKey = ["catalog-products"] as const;

export function useCatalogProducts(userId: string) {
  return useQuery({
    queryKey: [...catalogProductsKey, userId],
    queryFn: async ({ signal }) => {
      const products = await request<CatalogProduct[]>(userId, "", { signal });
      if (!Array.isArray(products)) throw new Error("Invalid product list");
      return products;
    },
  });
}

export function useProductPriceHistory(userId: string, productId: number, enabled: boolean) {
  return useQuery({
    queryKey: [...catalogProductsKey, userId, productId, "prices"],
    enabled,
    queryFn: async ({ signal }) => {
      const prices = await request<PriceRecord[]>(userId, `/${productId}/prices`, { signal });
      if (!Array.isArray(prices)) throw new Error("Invalid price history");
      return prices;
    },
  });
}

export function createProduct(userId: string, product: NewProduct) {
  return request<CatalogProduct>(userId, "", { method: "POST", body: JSON.stringify(product) });
}

export function editProduct(userId: string, productId: number, details: ProductDetails) {
  return request<CatalogProduct>(userId, `/${productId}`, { method: "PATCH", body: JSON.stringify(details) });
}

/** Add a price record. The previous price stays in the history and the new one applies to future registrations. */
export function addProductPrice(userId: string, productId: number, amount: string) {
  return request<CatalogProduct>(userId, `/${productId}/prices`, { method: "POST", body: JSON.stringify({ amount }) });
}

export function deactivateProduct(userId: string, productId: number) {
  return request<CatalogProduct>(userId, `/${productId}/deactivate`, { method: "POST" });
}

export function reactivateProduct(userId: string, productId: number) {
  return request<CatalogProduct>(userId, `/${productId}/reactivate`, { method: "POST" });
}
