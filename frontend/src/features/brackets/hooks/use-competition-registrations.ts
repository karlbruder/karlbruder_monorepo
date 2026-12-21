import { useQuery } from "@tanstack/react-query";
import { getRegistrations } from "@/features/brackets/api/competition";

export function useCompetitionRegistrations(id: number, admin: string, enabled: boolean) {
  return useQuery({
    queryKey: ["competition-registrations", id, admin],
    queryFn: ({ signal }) => getRegistrations(id, admin, signal),
    enabled,
  });
}
