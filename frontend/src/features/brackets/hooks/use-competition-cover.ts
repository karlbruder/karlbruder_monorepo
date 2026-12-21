import { useQuery } from "@tanstack/react-query";
import { getCompetitionCover } from "@/features/brackets/api/competition";

export function useCompetitionCover(id: number, viewerKey: string) {
  return useQuery({
    queryKey: ["competition-cover", id, viewerKey],
    queryFn: ({ signal }) => getCompetitionCover(id, signal),
    staleTime: 60_000,
    refetchInterval: 600_000,
  });
}
