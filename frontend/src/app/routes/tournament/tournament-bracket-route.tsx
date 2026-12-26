import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { ApplicationFooter } from "@/components/application-footer";
import { TournamentBracket } from "@/features/brackets/components/tournament-bracket";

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
        />
      ) : (
        <p role="alert">{t("invalidTournament")}</p>
      )}
      {matchId === undefined && <ApplicationFooter />}
    </div>
  );
}

// Mounted inside AuthenticatedLayout and StaffLayout; no second footer.
export function StaffTournamentBracketRoute() {
  const { t } = useTranslation("bracketRoute");
  const { tournamentId, matchId } = useParams();
  const { session, authReady } = useAuthSession();
  const id = Number(tournamentId);
  if (!authReady) return <p role="status">{t("loading")}</p>;
  if (session?.user.app_metadata?.karlbruder_role !== "admin") {
    return <p role="alert">{t("staffOnly")}</p>;
  }
  if (!Number.isSafeInteger(id) || id <= 0 || (matchId !== undefined && (!Number.isSafeInteger(Number(matchId)) || Number(matchId) <= 0))) return <p role="alert">{t("invalidTournament")}</p>;
  const account = session.user.id;
  return <TournamentBracket key={`${id}:${account}:staff`} id={id} matchId={matchId === undefined ? undefined : Number(matchId)} admin={account} account={account} viewerKey={`${account}:admin`} />;
}
