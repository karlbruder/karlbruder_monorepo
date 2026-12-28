import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { MatchDetails } from "@/features/brackets/api/schemas";
import { matchQueryKey } from "@/features/brackets/hooks/use-match";
import * as matchesApi from "@/features/brackets/staff/api/matches";
import * as penaltiesApi from "@/features/brackets/staff/api/penalties";
import type { MatchScope } from "@/features/brackets/staff/api/request";
import type { MatchResult, MatchVideo } from "@/features/brackets/staff/api/schemas";
import type { PenaltyActions } from "@/features/brackets/staff/types/penalty-actions";

export function useStaffMatch(id: number, matchId: number, viewerKey: string, admin: string) {
  return useQuery({
    queryKey: matchQueryKey(id, matchId, viewerKey, true),
    queryFn: ({ signal }) => matchesApi.getStaffMatch(id, matchId, admin, signal),
    refetchInterval: false,
    refetchOnWindowFocus: false,
  });
}

/** Runs one staff change against the cached revision and stores the returned match. */
function useMatchWrite(id: number, matchId: number, viewerKey: string, admin: string) {
  const client = useQueryClient();
  const key = matchQueryKey(id, matchId, viewerKey, true);
  return useMutation({
    onMutate: async () => { await client.cancelQueries({ queryKey: key, exact: true }); },
    mutationFn: (change: (scope: MatchScope) => Promise<MatchDetails>) => {
      const current = client.getQueryData<MatchDetails>(key);
      if (!current) throw new Error("unauthorizedOrUnavailable");
      return change({ id, matchId, account: admin, revision: current.revision });
    },
    onSuccess: (data) => {
      client.setQueryData(key, data);
      client.removeQueries({ queryKey: ["bracket", id], type: "inactive" });
      void client.invalidateQueries({ queryKey: ["bracket", id] });
      void client.invalidateQueries({ queryKey: ["match", id, matchId], predicate: item => item.queryKey[3] !== viewerKey || item.queryKey[4] !== true });
    },
    onError: () => { void client.invalidateQueries({ queryKey: key, exact: true }); },
  });
}

export function useMatchActions(id: number, matchId: number, viewerKey: string, admin: string) {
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

export function useMatchPenaltyActions(id: number, matchId: number, viewerKey: string, admin: string) {
  const { mutateAsync: run, isPending } = useMatchWrite(id, matchId, viewerKey, admin);
  // A penalty has one address and returns the bracket, so read the match again.
  const reread = (scope: MatchScope) => matchesApi.getStaffMatch(scope.id, scope.matchId, scope.account);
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
