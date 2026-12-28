import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { useMatch } from "@/features/brackets/hooks/use-match";
import { MatchView } from "@/features/brackets/components/match-view";
import { routes } from "@/routes";

export function TournamentMatch({ id, matchId, viewerKey }: { id: number; matchId: number; viewerKey: string }) {
  const { t } = useTranslation("bracket");
  const navigate = useNavigate();
  const location = useLocation();
  const query = useMatch(id, matchId, viewerKey);
  if (query.isLoading) return <p role="status">{t("loadingBracket")}</p>;
  if (query.isError || !query.data) return <p role="alert">{t("matchUnavailable")}</p>;
  const data = query.data;
  const bracketPath = routes.tournamentHref(id);
  const back = () => {
    if (location.state?.bracketPath === bracketPath) navigate(-1);
    else navigate(`${bracketPath}?${new URLSearchParams({ discipline: data.discipline })}`);
  };
  return <MatchView
    m={data.match}
    round={data.round}
    phase={data.phase}
    names={Object.fromEntries(data.participants.map(person => [person.id, person.name]))}
    clubs={Object.fromEntries(data.participants.map(person => [person.id, person.club]))}
    onBack={back}
    points={data.points}
    timeLimit={data.time_limit}
    penalties={data.penalties}
  />;
}
