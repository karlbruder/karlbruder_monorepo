import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getStaffTournamentCover } from "@/features/tournament/api/staff-tournaments";

export function staffTournamentCoverKey(tournamentId: number, userId: string) {
  return ["competition-cover", tournamentId, userId] as const;
}

export function useStaffTournamentCover(userId: string, tournamentId: number) {
  return useQuery({
    queryKey: staffTournamentCoverKey(tournamentId, userId),
    queryFn: ({ signal }) => getStaffTournamentCover(userId, tournamentId, signal),
  });
}

export function useRefreshStaffTournamentCover() {
  const client = useQueryClient();
  return async function refreshStaffTournamentCover() {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["competition-cover"] }),
      client.invalidateQueries({ queryKey: ["staff-tournament"] }),
    ]);
  };
}
