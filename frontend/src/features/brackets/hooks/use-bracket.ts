import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as bracketApi from "@/features/brackets/api/bracket";
import * as competitorsApi from "@/features/brackets/api/competitors";
import * as penaltiesApi from "@/features/brackets/api/penalties";
import type { BracketScope } from "@/features/brackets/api/request";
import * as roundsApi from "@/features/brackets/api/rounds";
import type { Bracket, ManualCompetitor, Phase } from "@/features/brackets/api/schemas";
import type { PenaltyActions } from "@/features/brackets/types/penalty-actions";

export const PUBLIC_BRACKET_REFRESH_INTERVAL_MS = 10_000;

export function bracketQueryKey(id: number, discipline: string, viewerKey: string, staff: boolean) {
  return ["bracket", id, discipline, viewerKey, staff ? "staff" : "public"] as const;
}

export function useBracketOverview(id: number, viewerKey: string) {
  return useQuery({
    queryKey: ["bracket-overview", id, viewerKey],
    queryFn: ({ signal }) => bracketApi.getOverview(id, signal),
  });
}

export function useBracket(id: number, discipline: string, viewerKey: string, admin?: string) {
  return useQuery({
    queryKey: bracketQueryKey(id, discipline, viewerKey, !!admin),
    queryFn: ({ signal }) => bracketApi.getBracket(id, discipline, signal, admin),
    refetchInterval: admin ? false : PUBLIC_BRACKET_REFRESH_INTERVAL_MS,
    refetchOnWindowFocus: !admin,
  });
}

/** Runs one staff change against the cached revision and stores the returned bracket. */
function useBracketWrite(id: number, discipline: string, viewerKey: string, admin?: string) {
  const client = useQueryClient();
  const key = bracketQueryKey(id, discipline, viewerKey, !!admin);
  return useMutation({
    onMutate: async () => {
      await client.cancelQueries({ queryKey: key, exact: true });
    },
    mutationFn: (change: (scope: BracketScope) => Promise<Bracket>) => {
      const current = client.getQueryData<Bracket>(key);
      if (!admin || !current) throw new Error("unauthorizedOrUnavailable");
      return change({ id, discipline, account: admin, revision: current.revision });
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

type ArenaBody<T extends (...args: never[]) => unknown> = Parameters<T>[1];

export function useBracketActions(id: number, discipline: string, viewerKey: string, admin?: string) {
  const { mutateAsync: run, isPending, isError, error } = useBracketWrite(id, discipline, viewerKey, admin);
  const actions = {
    addCompetitor: (competitor: ManualCompetitor) => run(scope => competitorsApi.addCompetitor(scope, competitor)),
    addCompetitors: (competitors: ManualCompetitor[]) => run(scope => competitorsApi.addCompetitors(scope, competitors)),
    importRegistrations: (registrationIds: number[], passIds: number[]) =>
      run(scope => competitorsApi.importRegistrations(scope, registrationIds, passIds)),
    setCompetitorActive: (competitorId: number, active: boolean) =>
      run(scope => competitorsApi.setCompetitorActive(scope, competitorId, active)),
    setRoundCount: (count: number | null) => run(scope => bracketApi.setRoundCount(scope, count)),
    finishQualification: () => run(scope => bracketApi.finishQualification(scope, true)),
    generateRound: (body: ArenaBody<typeof bracketApi.generateRound>) => run(scope => bracketApi.generateRound(scope, body)),
    generateFinals: (body: ArenaBody<typeof bracketApi.generateFinals>) => run(scope => bracketApi.generateFinals(scope, body)),
    generateTieBreaks: (body: ArenaBody<typeof bracketApi.generateTieBreaks>) =>
      run(scope => bracketApi.generateTieBreaks(scope, body)),
    resolveTieBreak: (tieBreakId: number, competitorIds: number[]) =>
      run(scope => bracketApi.resolveTieBreak(scope, tieBreakId, competitorIds)),
    publishResults: (resolvedIds?: number[]) => run(scope => bracketApi.publishResults(scope, resolvedIds)),
    invalidatePhase: (phase: Phase) => run(scope => bracketApi.invalidatePhase(scope, phase)),
    replacePairings: (roundId: number, body: Parameters<typeof roundsApi.replacePairings>[2]) =>
      run(scope => roundsApi.replacePairings(scope, roundId, body)),
    publishRound: (roundId: number) => run(scope => roundsApi.publishRound(scope, roundId)),
    closeRound: (roundId: number) => run(scope => roundsApi.closeRound(scope, roundId)),
  };
  return { actions, isPending, isError, error };
}

export type BracketActions = ReturnType<typeof useBracketActions>["actions"];

export function usePenaltyActions(id: number, discipline: string, viewerKey: string, admin?: string) {
  const { mutateAsync: run, isPending, isError, error } = useBracketWrite(id, discipline, viewerKey, admin);
  const actions: PenaltyActions = {
    create: body => run(scope => penaltiesApi.createOutsidePenalty(scope, body)),
    update: (penaltyId, body) => run(scope => penaltiesApi.updatePenalty(scope, penaltyId, body)),
    remove: penaltyId => run(scope => penaltiesApi.deletePenalty(scope, penaltyId)),
  };
  return { actions, isPending, isError, error };
}
