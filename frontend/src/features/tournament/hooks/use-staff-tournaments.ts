import { useQuery } from "@tanstack/react-query";
import {
  getStaffTournament,
  listAllStaffTournaments,
  type StaffTournament,
} from "@/features/tournament/api/staff-tournaments";

export function useStaffTournaments(userId: string) {
  return useQuery({
    queryKey: ["staff-tournaments", userId, "catalog"],
    queryFn: ({ signal }) => listAllStaffTournaments(userId, signal),
  });
}

export function useStaffTournament(userId: string, id: string, visitId: string) {
  return useQuery({
    queryKey: ["staff-tournament", userId, id, visitId],
    queryFn: ({ signal }) => getStaffTournament(userId, id, signal),
  });
}

export type { StaffTournament };
