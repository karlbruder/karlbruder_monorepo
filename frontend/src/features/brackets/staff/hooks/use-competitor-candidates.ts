import { useQuery } from "@tanstack/react-query";
import { getRegistrations } from "@/features/brackets/staff/api/competitors";

export function useCompetitorCandidates(id: number, admin: string, enabled: boolean, discipline?: string) {
  return useQuery({
    queryKey: ["bracket-registrations", id, admin, discipline],
    queryFn: ({ signal }) => getRegistrations(id, admin, signal, discipline),
    enabled,
  });
}
