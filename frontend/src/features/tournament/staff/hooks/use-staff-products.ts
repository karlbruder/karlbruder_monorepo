import { useQuery } from "@tanstack/react-query";
import { listStaffProducts } from "@/features/tournament/staff/api/staff-products";

export function useStaffProducts(userId: string, tournamentId?: string, enabled = true) {
  return useQuery({
    queryKey: ["staff-products", userId, tournamentId ?? "all"],
    enabled,
    queryFn: async ({ signal }) => {
      const products = await listStaffProducts(userId, tournamentId, signal);
      if (!Array.isArray(products)) throw new Error("Invalid product list");
      return products;
    },
  });
}
