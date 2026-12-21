import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { Navigate, useLocation, useParams } from "react-router-dom";
import TournamentRegistration from "@/features/tournament/components/tournament-registration";
import RegistrationSignInPrompt from "@/features/auth/components/registration-sign-in-prompt";
import { parseTournamentId } from "@/features/tournament/utils/tournament-registration-path";
import { routes } from "@/app/routes";

export function LegacyRegistrationRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const tournamentId = parseTournamentId(params.get("tournament_id"));
  if (!tournamentId) {
    params.delete("tournament_id");
    const search = params.toString();
    return <Navigate to={`${routes.tournaments}${search ? `?${search}` : ""}`} replace />;
  }
  params.delete("tournament_id");
  const registrationNumber = params.get("registration_number") ?? undefined;
  params.delete("registration_number");
  const path = routes.tournamentRegistrationHref(tournamentId, registrationNumber);
  const search = params.toString();
  if (!search) return <Navigate to={path} replace />;
  return <Navigate to={`${path}${path.includes("?") ? "&" : "?"}${search}`} replace />;
}

export default function RegistrationRoute() {
  const auth = useAuthSession();
  const location = useLocation();
  const { tournamentId: tournamentIdParam } = useParams();
  const returnTo = `${location.pathname}${location.search}`;
  const params = new URLSearchParams(location.search);
  const registrationNumber = params.get("registration_number") ?? undefined;
  const tournamentId = parseTournamentId(tournamentIdParam);
  const invalidLink = tournamentId === undefined
    || (registrationNumber !== undefined && !registrationNumber.trim())
    || params.getAll("registration_number").length > 1;
  return (
    <TournamentRegistration
      tournamentId={tournamentId}
      registrationNumber={registrationNumber}
      invalidLink={invalidLink}
      user={auth.session?.user ?? null}
      authReady={auth.authReady}
      authError={auth.authError === "unableToSignYouOut" ? null : auth.authError}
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
