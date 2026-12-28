import { useQuery } from "@tanstack/react-query";
import { getTournamentCover } from "@/features/tournament/api/tournament-cover";

export function useTournamentCover(id: number, viewerKey: string) {
  return useQuery({
    queryKey: ["bracket-cover", id, viewerKey],
    queryFn: ({ signal }) => getTournamentCover(id, signal),
    staleTime: 60_000,
    refetchInterval: 600_000,
  });
}
