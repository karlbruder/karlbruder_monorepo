import { useQuery } from "@tanstack/react-query";
import { getTournamentProducts } from "@/features/tournament/api/tournament-offered-products";

export function tournamentProductsQueryKey(tournamentId: number, userId: string) {
  return ["tournament-products", tournamentId, userId] as const;
}

export function useTournamentProducts(tournamentId: number, userId: string) {
  return useQuery({
    queryKey: tournamentProductsQueryKey(tournamentId, userId),
    queryFn: ({ signal }) => getTournamentProducts(tournamentId, userId, signal),
  });
}
