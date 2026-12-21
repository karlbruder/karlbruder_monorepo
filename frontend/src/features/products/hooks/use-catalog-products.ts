import { useQuery } from "@tanstack/react-query";
import {
  catalogProductsKey,
  listCatalogProducts,
  listProductPriceHistory,
} from "@/features/products/api/staff-catalog";

export function useCatalogProducts(userId: string) {
  return useQuery({
    queryKey: [...catalogProductsKey, userId],
    queryFn: async ({ signal }) => {
      const products = await listCatalogProducts(userId, signal);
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
      const prices = await listProductPriceHistory(userId, productId, signal);
      if (!Array.isArray(prices)) throw new Error("Invalid price history");
      return prices;
    },
  });
}
