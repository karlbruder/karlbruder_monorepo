import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { getMatch, mutateMatch, mutateMatchPenalty, type MatchDetails, type PenaltyWrite } from "@/features/brackets/api/bracket";
import { MatchDetail } from "@/features/brackets/components/match-detail";
import { routes } from "@/routes";

type PenaltyChange =
  | { action: "create"; body: Omit<PenaltyWrite, "revision"> }
  | { action: "update"; penaltyId: number; body: Omit<PenaltyWrite, "revision"> }
  | { action: "delete"; penaltyId: number };

export function TournamentMatch({ id, matchId, admin, viewerKey }: { id: number; matchId: number; admin?: string; viewerKey: string }) {
  const { t } = useTranslation("bracket");
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const key = ["match", id, matchId, viewerKey, !!admin] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getMatch(id, matchId, signal, admin),
    refetchInterval: admin ? false : 10_000,
    refetchOnWindowFocus: !admin,
  });
  const revision = () => {
    const current = client.getQueryData<MatchDetails>(key);
    if (!admin || !current) throw new Error("unauthorizedOrUnavailable");
    return current.revision;
  };
  const onSuccess = (data: MatchDetails) => {
    client.setQueryData(key, data);
    client.removeQueries({ queryKey: ["bracket", id], type: "inactive" });
    void client.invalidateQueries({ queryKey: ["bracket", id] });
    void client.invalidateQueries({ queryKey: ["match", id, matchId], predicate: item => item.queryKey[3] !== viewerKey || item.queryKey[4] !== !!admin });
  };
  const action = useMutation({
    onMutate: async () => { await client.cancelQueries({ queryKey: key, exact: true }); },
    mutationFn: (body: Record<string, unknown>) => {
      const payload: Record<string, unknown> = { ...body, revision: revision() };
      delete payload.match_id;
      delete payload.phase;
      delete payload.round_number;
      return mutateMatch(id, matchId, admin!, payload);
    },
    onSuccess,
    onError: () => { void client.invalidateQueries({ queryKey: key, exact: true }); },
  });
  const penalty = useMutation({
    onMutate: async () => { await client.cancelQueries({ queryKey: key, exact: true }); },
    mutationFn: (change: PenaltyChange) => mutateMatchPenalty(id, matchId, admin!, change, revision()),
    onSuccess,
    onError: () => { void client.invalidateQueries({ queryKey: key, exact: true }); },
  });
  if (query.isLoading) return <p role="status">{t("loadingBracket")}</p>;
  if (query.isError || !query.data) return <p role="alert">{t("matchUnavailable")}</p>;
  const data = query.data;
  const bracketPath = admin ? routes.staffTournamentBracketHref(id) : routes.tournamentHref(id);
  const back = () => {
    if (location.state?.bracketPath === bracketPath) navigate(-1);
    else navigate(`${bracketPath}?${new URLSearchParams({ discipline: data.discipline })}`);
  };
  return <MatchDetail
    m={data.match}
    round={data.round}
    phase={data.phase}
    names={Object.fromEntries(data.participants.map(person => [person.id, person.name]))}
    clubs={Object.fromEntries(data.participants.map(person => [person.id, person.club]))}
    admin={!!admin}
    act={action.mutateAsync}
    busy={action.isPending}
    close={back}
    points={data.points}
    timeLimit={data.time_limit}
    penalties={data.penalties}
    mutatePenalty={admin ? penalty.mutateAsync : undefined}
    penaltyBusy={penalty.isPending}
  />;
}
