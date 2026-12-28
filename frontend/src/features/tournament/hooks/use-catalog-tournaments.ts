import { useQuery } from "@tanstack/react-query";
import { getTournaments } from "@/features/tournament/api/catalog-tournaments";

export function useCatalogTournaments(viewerId: string | undefined, viewerRole: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["catalog-tournaments", viewerId, viewerRole],
    queryFn: ({ signal }) => getTournaments(signal),
    enabled,
  });
}
