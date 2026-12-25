import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createPenalty,
  deletePenalty,
  getCompetition,
  getOverview,
  mutateCompetition,
  updatePenalty,
  type Competition,
  type PenaltyWrite,
} from "@/features/brackets/api/competition";

export const PUBLIC_COMPETITION_REFRESH_INTERVAL_MS = 10_000;

export function competitionQueryKey(id: number, modality: string, viewerKey: string, staff: boolean) {
  return ["competition", id, modality, viewerKey, staff ? "staff" : "public"] as const;
}

export function useCompetitionOverview(id: number, viewerKey: string) {
  return useQuery({
    queryKey: ["competition-overview", id, viewerKey],
    queryFn: ({ signal }) => getOverview(id, signal),
  });
}

export function useCompetition(id: number, modality: string, viewerKey: string, admin?: string) {
  return useQuery({
    queryKey: competitionQueryKey(id, modality, viewerKey, !!admin),
    queryFn: ({ signal }) => getCompetition(id, modality, signal, admin),
    refetchInterval: admin ? false : PUBLIC_COMPETITION_REFRESH_INTERVAL_MS,
    refetchOnWindowFocus: !admin,
  });
}

export function useCompetitionMutation(id: number, modality: string, viewerKey: string, admin?: string) {
  const client = useQueryClient();
  const key = competitionQueryKey(id, modality, viewerKey, !!admin);
  return useMutation({
    onMutate: async () => {
      await client.cancelQueries({ queryKey: key, exact: true });
    },
    mutationFn: (body: Record<string, unknown>) => {
      const current = client.getQueryData<Competition>(key);
      if (!admin || !current) throw new Error("unauthorizedOrUnavailable");
      return mutateCompetition(id, modality, admin, { ...body, revision: current.revision });
    },
    onSuccess: (data) => {
      client.setQueryData(key, data);
      void client.invalidateQueries({
        queryKey: ["competition", id, modality],
        predicate: (query) => query.queryKey[3] !== viewerKey || query.queryKey[4] !== "staff",
      });
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: key, exact: true });
    },
  });
}

type PenaltyMutation =
  | { action: "create"; body: Omit<PenaltyWrite, "revision"> }
  | { action: "update"; penaltyId: number; body: Omit<PenaltyWrite, "revision"> }
  | { action: "delete"; penaltyId: number };

export function usePenaltyMutation(id: number, modality: string, viewerKey: string, admin?: string) {
  const client = useQueryClient();
  const key = competitionQueryKey(id, modality, viewerKey, !!admin);
  return useMutation({
    onMutate: async () => {
      await client.cancelQueries({ queryKey: key, exact: true });
    },
    mutationFn: (change: PenaltyMutation) => {
      const current = client.getQueryData<Competition>(key);
      if (!admin || !current) throw new Error("unauthorizedOrUnavailable");
      if (change.action === "create") {
        return createPenalty(id, modality, admin, { ...change.body, revision: current.revision });
      }
      if (change.action === "update") {
        return updatePenalty(id, modality, admin, change.penaltyId, { ...change.body, revision: current.revision });
      }
      return deletePenalty(id, modality, admin, change.penaltyId, current.revision);
    },
    onSuccess: (data) => {
      client.setQueryData(key, data);
      void client.invalidateQueries({
        queryKey: ["competition", id, modality],
        predicate: (query) => query.queryKey[3] !== viewerKey || query.queryKey[4] !== "staff",
      });
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: key, exact: true });
    },
  });
}
