import { useQuery } from "@tanstack/react-query";
import { getStaffTournament, listStaffTournaments } from "@/features/tournament/api/staff-tournaments";
import type { StaffTournament } from "@/features/tournament/api/schemas";

export function useStaffTournaments(userId: string, offset: number) {
  return useQuery({
    queryKey: ["staff-tournaments", userId, offset],
    queryFn: ({ signal }) => listStaffTournaments(userId, offset, signal),
  });
}

export function useStaffTournament(userId: string, id: string, visitId: string) {
  return useQuery({
    queryKey: ["staff-tournament", userId, id, visitId],
    queryFn: ({ signal }) => getStaffTournament(userId, id, signal),
  });
}

export type { StaffTournament };
