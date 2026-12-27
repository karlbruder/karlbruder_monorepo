import { useQuery } from "@tanstack/react-query";
import { getTournaments } from "@/features/brackets/api/tournaments";

export function useBracketsTournaments(viewerId: string | undefined, viewerRole: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["brackets-tournaments", viewerId, viewerRole],
    queryFn: ({ signal }) => getTournaments(signal),
    enabled,
  });
}
