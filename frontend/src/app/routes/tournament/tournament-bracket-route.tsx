import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { ApplicationFooter } from "@/components/application-footer";
import { TournamentBracket } from "@/features/brackets/components/tournament-bracket";
import { RegistrationStatus } from "@/features/tournament/components/registration-status";
import { TournamentCover } from "@/features/tournament/components/tournament-cover";
import { useQuery } from "@tanstack/react-query";
import { getTournament } from "@/features/tournament/api/tournament-event";
import { useOwnTournamentRegistrations } from "@/features/tournament/hooks/use-own-tournament-registrations";
import { hasTournamentStarted } from "@/features/tournament/utils/competition-visibility";

export default function TournamentBracketRoute() {
  const { t } = useTranslation("bracketRoute");
  const { tournamentId, matchId } = useParams();
  const { session, authReady } = useAuthSession();
  const id = Number(tournamentId);
  const role = session?.user.app_metadata?.karlbruder_role;
  const viewerKey = `${session?.user.id ?? "guest"}:${role ?? "guest"}`;
  const event = useQuery({
    queryKey: ["tournaments", id, "registration-entry", session?.user.id ?? "guest"],
    queryFn: ({ signal }) => getTournament(id, session?.user.id, signal),
    enabled: authReady && Number.isSafeInteger(id) && id > 0,
  });
  const competitionOpen = hasTournamentStarted(event.data);
  const registrations = useOwnTournamentRegistrations(matchId === undefined && Number.isSafeInteger(id) && id > 0 ? id : undefined, session?.user.id ?? "");
  const active = registrations.data?.filter(item => item.registration_status !== "cancelled") ?? [];
  const own = active.some(item => item.user_id !== undefined)
    ? active.find(item => item.user_id === session?.user.id)
    : active[0];
  const registrationNumber = own?.registration_number;
  const registrationUnknown = Boolean(session && !registrations.isSuccess);


  return (
    <div className={`application-page${matchId !== undefined ? " match-workspace" : ""}`}>
      {!authReady || event.isLoading && event.fetchStatus !== "idle" ? (
        <p role="status">{t("loading")}</p>
      ) : Number.isSafeInteger(id) && id > 0 && (matchId === undefined || (Number.isSafeInteger(Number(matchId)) && Number(matchId) > 0)) && (matchId === undefined || competitionOpen) ? (
        <TournamentBracket
          key={`${id}:${viewerKey}`}
          id={id}
          matchId={matchId === undefined ? undefined : Number(matchId)}
          account={session?.user.id}
          viewerKey={viewerKey}
          competitionOpen={competitionOpen}
          canManage={role === "admin"}
          registrationNumber={registrationNumber}
          registrationStatus={own ? <RegistrationStatus status={own.registration_status} /> : undefined}
          registrationUnknown={registrationUnknown}
          renderCover={tournament => <TournamentCover id={tournament.id} name={tournament.name} startsAt={tournament.starts_at} viewerKey={viewerKey} overview />}
        />
      ) : (
        <p role="alert">{t(matchId !== undefined && !competitionOpen ? "competitionUnavailable" : "invalidTournament")}</p>
      )}
      {matchId === undefined && <ApplicationFooter />}
    </div>
  );
}
