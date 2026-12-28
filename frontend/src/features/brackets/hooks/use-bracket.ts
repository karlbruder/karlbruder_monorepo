import { useQuery } from "@tanstack/react-query";
import * as bracketApi from "@/features/brackets/api/bracket";

export const PUBLIC_BRACKET_REFRESH_INTERVAL_MS = 10_000;

export function bracketQueryKey(id: number, discipline: string, viewerKey: string, staff: boolean) {
  return ["bracket", id, discipline, viewerKey, staff ? "staff" : "public"] as const;
}

export function useBracketOverview(id: number, viewerKey: string) {
  return useQuery({
    queryKey: ["bracket-overview", id, viewerKey],
    queryFn: ({ signal }) => bracketApi.getOverview(id, signal),
  });
}

export function useBracket(id: number, discipline: string, viewerKey: string) {
  return useQuery({
    queryKey: bracketQueryKey(id, discipline, viewerKey, false),
    queryFn: ({ signal }) => bracketApi.getBracket(id, discipline, signal),
    refetchInterval: PUBLIC_BRACKET_REFRESH_INTERVAL_MS,
    refetchOnWindowFocus: true,
  });
}
