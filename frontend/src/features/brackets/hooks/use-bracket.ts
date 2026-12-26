import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createPenalty,
  deletePenalty,
  getBracket,
  getOverview,
  mutateBracket,
  updatePenalty,
  type Bracket,
  type PenaltyWrite,
} from "@/features/brackets/api/bracket";

export const PUBLIC_BRACKET_REFRESH_INTERVAL_MS = 10_000;

export function bracketQueryKey(id: number, discipline: string, viewerKey: string, staff: boolean) {
  return ["bracket", id, discipline, viewerKey, staff ? "staff" : "public"] as const;
}

export function useBracketOverview(id: number, viewerKey: string) {
  return useQuery({
    queryKey: ["bracket-overview", id, viewerKey],
    queryFn: ({ signal }) => getOverview(id, signal),
  });
}

export function useBracket(id: number, discipline: string, viewerKey: string, admin?: string) {
  return useQuery({
    queryKey: bracketQueryKey(id, discipline, viewerKey, !!admin),
    queryFn: ({ signal }) => getBracket(id, discipline, signal, admin),
    refetchInterval: admin ? false : PUBLIC_BRACKET_REFRESH_INTERVAL_MS,
    refetchOnWindowFocus: !admin,
  });
}

export function useBracketMutation(id: number, discipline: string, viewerKey: string, admin?: string) {
  const client = useQueryClient();
  const key = bracketQueryKey(id, discipline, viewerKey, !!admin);
  return useMutation({
    onMutate: async () => {
      await client.cancelQueries({ queryKey: key, exact: true });
    },
    mutationFn: (body: Record<string, unknown>) => {
      const current = client.getQueryData<Bracket>(key);
      if (!admin || !current) throw new Error("unauthorizedOrUnavailable");
      return mutateBracket(id, discipline, admin, { ...body, revision: current.revision });
    },
    onSuccess: (data) => {
      client.setQueryData(key, data);
      void client.invalidateQueries({
        queryKey: ["bracket", id, discipline],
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

export function usePenaltyMutation(id: number, discipline: string, viewerKey: string, admin?: string) {
  const client = useQueryClient();
  const key = bracketQueryKey(id, discipline, viewerKey, !!admin);
  return useMutation({
    onMutate: async () => {
      await client.cancelQueries({ queryKey: key, exact: true });
    },
    mutationFn: (change: PenaltyMutation) => {
      const current = client.getQueryData<Bracket>(key);
      if (!admin || !current) throw new Error("unauthorizedOrUnavailable");
      if (change.action === "create") {
        return createPenalty(id, discipline, admin, { ...change.body, revision: current.revision });
      }
      if (change.action === "update") {
        return updatePenalty(id, discipline, admin, change.penaltyId, { ...change.body, revision: current.revision });
      }
      return deletePenalty(id, discipline, admin, change.penaltyId, current.revision);
    },
    onSuccess: (data) => {
      client.setQueryData(key, data);
      void client.invalidateQueries({
        queryKey: ["bracket", id, discipline],
        predicate: (query) => query.queryKey[3] !== viewerKey || query.queryKey[4] !== "staff",
      });
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: key, exact: true });
    },
  });
}
