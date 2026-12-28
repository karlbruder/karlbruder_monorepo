import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { MatchDetail } from "@/features/brackets/staff/components/match-detail";
import { useMatchActions, useMatchPenaltyActions, useStaffMatch } from "@/features/brackets/staff/hooks/use-staff-match";
import { routes } from "@/routes";

export function StaffTournamentMatch({ id, matchId, admin, viewerKey }: { id: number; matchId: number; admin: string; viewerKey: string }) {
  const { t } = useTranslation("bracket");
  const navigate = useNavigate();
  const location = useLocation();
  const query = useStaffMatch(id, matchId, viewerKey, admin);
  const match = useMatchActions(id, matchId, viewerKey, admin);
  const penalty = useMatchPenaltyActions(id, matchId, viewerKey, admin);
  if (query.isLoading) return <p role="status">{t("loadingBracket")}</p>;
  if (query.isError || !query.data) return <p role="alert">{t("matchUnavailable")}</p>;
  const data = query.data;
  const bracketPath = routes.staffTournamentBracketHref(id);
  const back = () => {
    const fallback = `${bracketPath}?${new URLSearchParams({ discipline: data.discipline, phase: data.phase, round: String(data.round.number) })}`;
    if (location.state?.bracketPath === bracketPath) navigate(-1);
    else navigate(fallback, { replace: true });
  };
  return <MatchDetail
    m={data.match}
    round={data.round}
    phase={data.phase}
    names={Object.fromEntries(data.participants.map(person => [person.id, person.name]))}
    clubs={Object.fromEntries(data.participants.map(person => [person.id, person.club]))}
    actions={match.actions}
    busy={match.isPending}
    close={back}
    points={data.points}
    timeLimit={data.time_limit}
    penalties={data.penalties}
    penaltyActions={penalty.actions}
    penaltyBusy={penalty.isPending}
  />;
}
