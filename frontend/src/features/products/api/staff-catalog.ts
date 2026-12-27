import { apiFetch } from "@/lib/api-client";
import type { CatalogProduct, PriceRecord, ProductDetails, NewProduct } from "@/features/products/api/schemas";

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

export function listCatalogProducts(userId: string, signal?: AbortSignal) {
  return request<CatalogProduct[]>(userId, "", { signal });
}

export function listProductPriceHistory(userId: string, productId: number, signal?: AbortSignal) {
  return request<PriceRecord[]>(userId, `/${productId}/prices`, { signal });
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
