import { useQuery } from "@tanstack/react-query";
import { getOwnRegistration } from "@/features/tournament/api/registrations";

export function ownerRegistrationQueryKey(tournamentId: number, registrationNumber: string, userId: string) {
  return ["tournaments", tournamentId, "registrations", registrationNumber, "owner", userId] as const;
}

export function useOwnerRegistration(tournamentId: number, registrationNumber: string, userId: string) {
  return useQuery({
    queryKey: ownerRegistrationQueryKey(tournamentId, registrationNumber, userId),
    queryFn: ({ signal }) => getOwnRegistration(tournamentId, registrationNumber, userId, signal),
  });
}
