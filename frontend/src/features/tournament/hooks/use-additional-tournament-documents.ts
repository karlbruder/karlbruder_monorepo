import { useQuery } from "@tanstack/react-query";
import { listAdditionalTournamentDocuments } from "@/features/tournament/api/additional-tournament-documents";

export function additionalTournamentDocumentsKey(userId: string, tournamentId: number) {
  return ["additional-tournament-documents", userId, tournamentId];
}

export function useAdditionalTournamentDocuments(userId: string, tournamentId: number, enabled = true) {
  return useQuery({
    queryKey: additionalTournamentDocumentsKey(userId, tournamentId),
    enabled,
    queryFn: ({ signal }) => listAdditionalTournamentDocuments(userId, tournamentId, signal),
  });
}
