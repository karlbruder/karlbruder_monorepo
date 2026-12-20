import { i18n } from "@/lib/i18n";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useLanguage } from "@/hooks/use-language";
import { buildSignInPath } from "@/features/auth/utils/account-navigation";

export function AuthenticatedLayout() {
  const { authReady, session, sessionLapsed } = useAuthSession();
  const { language } = useLanguage();
  const loadingMessage = i18n.t("restoringSession", { lng: language, ns: "common" });
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}`;

  if (!authReady) {
    return (
      <main className="app-center">
        <p role="status">{loadingMessage}</p>
      </main>
    );
  }

  if (!session) {
    return <Navigate to={buildSignInPath(returnTo, { sessionExpired: sessionLapsed })} replace />;
  }

  return <Outlet key={session.user.id} />;
}
