import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { ProductCatalog } from "@/features/products/components/product-catalog";
import type { KnownUse, KnownUsesSource } from "@/features/products/types/known-uses";
import { useStaffProducts } from "@/features/tournament/api/staff-products";
import { useLanguage } from "@/hooks/use-language";

/** Linked tournaments are the only known product uses today. Add other consumers here. */
export function StaffCatalogRoute() {
  const { session } = useAuthSession();
  const { language } = useLanguage();
  const client = useQueryClient();
  const userId = session!.user.id;
  const tournamentProducts = useStaffProducts(userId);
  const { data, isError, refetch } = tournamentProducts;
  const kindLabel = language === "en" ? "Tournament" : "Torneio";

  const uses = useMemo(() => data && new Map(data.map(product => [product.id, product.tournaments.map((event): KnownUse => ({
    key: `tournament-${event.id}`,
    kindLabel,
    name: event.name,
    href: `/staff/tournaments/${event.id}`,
  }))])), [data, kindLabel]);

  const knownUses: KnownUsesSource = {
    uses,
    failed: isError,
    reload: async () => { await refetch(); },
  };

  return <ProductCatalog userId={userId} language={language} knownUses={knownUses}
    onChanged={() => client.invalidateQueries({ queryKey: ["staff-products"] })} />;
}
