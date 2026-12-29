import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { Navigate, useLocation, useParams } from "react-router-dom";
import TournamentRegistration from "@/features/tournament/components/tournament-registration";
import RegistrationSignInPrompt from "@/features/auth/components/registration-sign-in-prompt";
import { parseTournamentId } from "@/features/tournament/utils/tournament-registration-path";
import { routes } from "@/routes";

export function LegacyRegistrationRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const tournamentId = parseTournamentId(params.get("tournament_id"));
  if (!tournamentId) {
    params.delete("tournament_id");
    const search = params.toString();
    return <Navigate to={`${routes.tournaments}${search ? `?${search}` : ""}${location.hash}`} replace />;
  }
  params.delete("tournament_id");
  const registrationNumber = params.get("registration_number") ?? undefined;
  params.delete("registration_number");
  const path = routes.tournamentRegistrationHref(tournamentId, registrationNumber);
  const search = params.toString();
  if (!search) return <Navigate to={`${path}${location.hash}`} replace />;
  return <Navigate to={`${path}${path.includes("?") ? "&" : "?"}${search}${location.hash}`} replace />;
}

export default function RegistrationRoute() {
  const auth = useAuthSession();
  const location = useLocation();
  const { tournamentId: tournamentIdParam } = useParams();
  const returnTo = `${location.pathname}${location.search}${location.hash}`;
  const params = new URLSearchParams(location.search);
  const registrationNumber = params.get("registration_number") ?? undefined;
  const tournamentId = parseTournamentId(tournamentIdParam);
  const invalidLink = tournamentId === undefined
    || (registrationNumber !== undefined && !registrationNumber.trim())
    || params.getAll("registration_number").length > 1;
  const discipline = params.get("discipline");
  const tournamentHref = tournamentId && !invalidLink
    ? `${routes.tournamentHref(tournamentId)}${discipline ? `?${new URLSearchParams({ discipline })}` : ""}`
    : undefined;
  return (
    <TournamentRegistration
      tournamentId={tournamentId}
      tournamentHref={tournamentHref}
      registrationNumber={registrationNumber}
      invalidLink={invalidLink}
      user={auth.session?.user ?? null}
      authReady={auth.authReady}
      authError={auth.authError === "unableToSignYouOut" || auth.authError === "unableToConfirmRemoteSignOut" ? null : auth.authError}
      signInButton={
        <RegistrationSignInPrompt
          returnTo={returnTo}
          googleLoading={auth.authLoading}
          onGoogleSignIn={() => auth.signInWithGoogle(`${window.location.origin}${returnTo}`)}
        />
      }
    />
  );
}
