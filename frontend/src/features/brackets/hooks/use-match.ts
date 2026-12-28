import { useQuery } from "@tanstack/react-query";
import * as matchesApi from "@/features/brackets/api/matches";

export const matchQueryKey = (id: number, matchId: number, viewerKey: string, staff: boolean) =>
  ["match", id, matchId, viewerKey, staff] as const;

export function useMatch(id: number, matchId: number, viewerKey: string) {
  return useQuery({
    queryKey: matchQueryKey(id, matchId, viewerKey, false),
    queryFn: ({ signal }) => matchesApi.getMatch(id, matchId, signal),
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
  });
}
