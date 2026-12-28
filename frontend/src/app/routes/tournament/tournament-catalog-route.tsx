import { TournamentCatalog } from "@/features/tournament/components/tournament-catalog";
import { ApplicationFooter } from "@/components/application-footer";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";

export default function TournamentCatalogRoute() {
  const { session, authReady } = useAuthSession();

  return (
    <div className="application-page">
      <TournamentCatalog
        authReady={authReady}
        viewerId={session?.user.id}
        viewerRole={session?.user.app_metadata?.karlbruder_role}
      />

      <ApplicationFooter />
    </div>
  );
}
