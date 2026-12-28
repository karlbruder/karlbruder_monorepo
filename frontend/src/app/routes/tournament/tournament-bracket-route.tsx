import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { ApplicationFooter } from "@/components/application-footer";
import { TournamentBracket } from "@/features/brackets/components/tournament-bracket";
import { TournamentCover } from "@/features/tournament/components/tournament-cover";

export default function TournamentBracketRoute() {
  const { t } = useTranslation("bracketRoute");
  const { tournamentId, matchId } = useParams();
  const { session, authReady } = useAuthSession();
  const id = Number(tournamentId);
  const role = session?.user.app_metadata?.karlbruder_role;
  const viewerKey = `${session?.user.id ?? "guest"}:${role ?? "guest"}`;

  return (
    <div className={`application-page${matchId !== undefined ? " match-workspace" : ""}`}>
      {!authReady ? (
        <p role="status">{t("loading")}</p>
      ) : Number.isSafeInteger(id) && id > 0 && (matchId === undefined || (Number.isSafeInteger(Number(matchId)) && Number(matchId) > 0)) ? (
        <TournamentBracket
          key={`${id}:${viewerKey}`}
          id={id}
          matchId={matchId === undefined ? undefined : Number(matchId)}
          account={session?.user.id}
          viewerKey={viewerKey}
          canManage={role === "admin"}
          renderCover={tournament => <TournamentCover id={tournament.id} name={tournament.name} startsAt={tournament.starts_at} viewerKey={viewerKey} overview />}
        />
      ) : (
        <p role="alert">{t("invalidTournament")}</p>
      )}
      {matchId === undefined && <ApplicationFooter />}
    </div>
  );
}
