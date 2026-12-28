import { useQuery } from "@tanstack/react-query";
import { getOwnRegistration } from "@/features/tournament/api/registrations";
import { getTournament } from "@/features/tournament/api/tournament-event";
import { getRegistrationSummary, listStaffRegistrations } from "@/features/tournament/staff/api/staff-registrations";

export function useStaffRegistrations(userId: string, tournamentId: string, enabled = true) {
  return useQuery({
    queryKey: ["staff-registrations", userId, tournamentId],
    queryFn: ({ signal }) => listStaffRegistrations(userId, tournamentId, signal),
    refetchOnMount: "always",
    enabled,
  });
}

export function useStaffRegistrationTotals(userId: string, tournamentId: string, enabled = true) {
  return useQuery({
    queryKey: ["staff-registration-totals", userId, tournamentId],
    queryFn: ({ signal }) => getRegistrationSummary(userId, tournamentId, signal),
    refetchOnMount: "always",
    enabled,
  });
}

export function useStaffRegistrationDetail(userId: string, tournamentId: string, registrationNumber: string | undefined) {
  return useQuery({
    queryKey: ["staff-registration", userId, tournamentId, registrationNumber],
    queryFn: ({ signal }) => getOwnRegistration(Number(tournamentId), registrationNumber!, userId, signal),
    enabled: !!registrationNumber,
  });
}

export function useStaffRegistrationTournament(userId: string, tournamentId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["staff-registration-tournament", userId, tournamentId],
    queryFn: ({ signal }) => getTournament(Number(tournamentId), userId, signal),
    enabled,
  });
}
