import { useQuery } from "@tanstack/react-query";
import { getTournament } from "@/features/tournament/api/tournament-event";
export function useRegistrationTournament(tournamentId: number | undefined, userId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["tournaments", tournamentId, "registration-entry", userId ?? "guest"],
    queryFn: ({ signal }) => getTournament(tournamentId!, userId, signal),
    enabled: enabled && tournamentId !== undefined,
  });
}
