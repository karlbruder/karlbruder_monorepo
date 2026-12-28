import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as matchesApi from "@/features/brackets/api/matches";
import * as penaltiesApi from "@/features/brackets/api/penalties";
import type { MatchScope } from "@/features/brackets/api/request";
import type { MatchDetails, MatchResult, MatchVideo } from "@/features/brackets/api/schemas";
import type { PenaltyActions } from "@/features/brackets/types/penalty-actions";

const matchQueryKey = (id: number, matchId: number, viewerKey: string, staff: boolean) =>
  ["match", id, matchId, viewerKey, staff] as const;

export function useMatch(id: number, matchId: number, viewerKey: string, admin?: string) {
  return useQuery({
    queryKey: matchQueryKey(id, matchId, viewerKey, !!admin),
    queryFn: ({ signal }) => matchesApi.getMatch(id, matchId, signal, admin),
    refetchInterval: admin ? false : 10_000,
    refetchOnWindowFocus: !admin,
  });
}

/** Runs one staff change against the cached revision and stores the returned match. */
function useMatchWrite(id: number, matchId: number, viewerKey: string, admin?: string) {
  const client = useQueryClient();
  const key = matchQueryKey(id, matchId, viewerKey, !!admin);
  return useMutation({
    onMutate: async () => { await client.cancelQueries({ queryKey: key, exact: true }); },
    mutationFn: (change: (scope: MatchScope) => Promise<MatchDetails>) => {
      const current = client.getQueryData<MatchDetails>(key);
      if (!admin || !current) throw new Error("unauthorizedOrUnavailable");
      return change({ id, matchId, account: admin, revision: current.revision });
    },
    onSuccess: (data) => {
      client.setQueryData(key, data);
      client.removeQueries({ queryKey: ["bracket", id], type: "inactive" });
      void client.invalidateQueries({ queryKey: ["bracket", id] });
      void client.invalidateQueries({ queryKey: ["match", id, matchId], predicate: item => item.queryKey[3] !== viewerKey || item.queryKey[4] !== !!admin });
    },
    onError: () => { void client.invalidateQueries({ queryKey: key, exact: true }); },
  });
}

export function useMatchActions(id: number, matchId: number, viewerKey: string, admin?: string) {
  const { mutateAsync: run, isPending } = useMatchWrite(id, matchId, viewerKey, admin);
  const actions = {
    start: () => run(matchesApi.startMatch),
    restart: () => run(matchesApi.restartMatch),
    reopen: () => run(matchesApi.reopenMatch),
    saveResult: (result: MatchResult) => run(scope => matchesApi.saveMatchResult(scope, result)),
    saveVideo: (video: MatchVideo) => run(scope => matchesApi.saveMatchVideo(scope, video)),
  };
  return { actions, isPending };
}

export type MatchActions = ReturnType<typeof useMatchActions>["actions"];

export function useMatchPenaltyActions(id: number, matchId: number, viewerKey: string, admin?: string) {
  const { mutateAsync: run, isPending } = useMatchWrite(id, matchId, viewerKey, admin);
  // A penalty has one address and returns the bracket, so read the match again.
  const reread = (scope: MatchScope) => matchesApi.getMatch(scope.id, scope.matchId, undefined, scope.account);
  const actions: PenaltyActions = {
    create: body => run(scope => penaltiesApi.createMatchPenalty(scope, body)),
    update: (penaltyId, body) => run(async scope => {
      await penaltiesApi.updatePenalty(scope, penaltyId, body);
      return reread(scope);
    }),
    remove: penaltyId => run(async scope => {
      await penaltiesApi.deletePenalty(scope, penaltyId);
      return reread(scope);
    }),
  };
  return { actions, isPending };
}
