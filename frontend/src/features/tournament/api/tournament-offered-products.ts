import { apiFetch } from "@/lib/api-client";

export type TournamentProduct = {
  consumes_capacity?: boolean;
  capacity_full?: boolean;
  id: number;
  product_id: number;
  name: string;
  description: string;
  price_id: number | null;
  amount: string | number | null;
  currency: string | null;
};

export async function getTournamentProducts(id: number, userId?: string, signal?: AbortSignal): Promise<TournamentProduct[]> {
  const response = await apiFetch(`/tournaments/${id}/products`, { signal }, { authentication: "optional", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  const body: unknown = await response.json();
  if (!Array.isArray(body) || !body.every((option: unknown) => {
    if (!option || typeof option !== "object") return false;
    const item = option as Record<string, unknown>;
    return Number.isSafeInteger(item.id) && Number.isSafeInteger(item.product_id)
      && typeof item.name === "string" && typeof item.description === "string"
      && (item.price_id === null || Number.isSafeInteger(item.price_id))
      && (item.amount === null || typeof item.amount === "string" || typeof item.amount === "number")
      && (item.currency === null || typeof item.currency === "string");
  })) throw new Error("invalid-tournament-products");
  return body as TournamentProduct[];
}
