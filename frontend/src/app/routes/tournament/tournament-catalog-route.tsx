import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { TournamentCatalog } from "@/features/tournament/components/tournament-catalog";
import { ApplicationFooter } from "@/components/application-footer";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";

export default function TournamentCatalogRoute() {
  const { session, authReady } = useAuthSession();
  const location = useLocation();
  const { t } = useTranslation("navigation");

  return (
    <div className="application-page">
      {authReady && !session && location.state?.signedOut === true && <p className="signed-out-notice" role="status">{t("signedOut")}</p>}
      <TournamentCatalog
        authReady={authReady}
        viewerId={session?.user.id}
        viewerRole={session?.user.app_metadata?.karlbruder_role}
      />

      <ApplicationFooter />
    </div>
  );
}
