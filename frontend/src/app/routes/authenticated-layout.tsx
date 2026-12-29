import { useTranslation } from "react-i18next";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { buildSignInPath } from "@/features/auth/utils/account-navigation";

export function AuthenticatedLayout() {
  const { authReady, session, sessionLapsed } = useAuthSession();
  const { t } = useTranslation("common");
  const loadingMessage = t("restoringSession");
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}${location.hash}`;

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
