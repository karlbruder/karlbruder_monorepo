import { NavLink, Outlet, useLocation, matchPath } from "react-router-dom";
import { ApplicationHeader } from "@/components/application-header";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { accountProfile } from "@/features/auth/utils/account-profile";
import { useLanguage } from "@/hooks/use-language";
import { useTranslation } from "react-i18next";
import { routes } from "@/routes";

export function ApplicationLayout() {
  const { authReady, session, signOut, authError } = useAuthSession();
  const { language, locale, changeLanguage } = useLanguage();
  const { t } = useTranslation("navigation");
  const location = useLocation();
  const user = authReady ? session?.user : undefined;
  const signOutError = authError === "unableToSignYouOut";

  return (
    <div className="application-shell" lang={locale}>
      <ApplicationHeader
        compact={!!(matchPath("/tournaments/:id/matches/:matchId", location.pathname) || matchPath("/staff/tournaments/:id/competition/matches/:matchId", location.pathname))}
        language={language}
        onLanguageChange={changeLanguage}
        routeKey={location.key}
        account={user ? { ...accountProfile(user), onSignOut: signOut } : undefined}
        navigation={<>
          {user && <NavLink to={routes.home} end>{t("home")}</NavLink>}
          {user && <NavLink to={routes.registrations}>{t("myRegistrations")}</NavLink>}
          <NavLink to={routes.tournaments}>{t("tournaments")}</NavLink>
          {user?.app_metadata?.karlbruder_role === "admin" && (
            <NavLink to={routes.staffTournaments} className={location.pathname.startsWith("/staff/") ? "current-section" : undefined}>
              {t("administration")}
            </NavLink>
          )}
          {authReady && !user && <NavLink to={routes.signIn}>{t("signIn")}</NavLink>}
        </>}
      />
      {signOutError && <p className="error-message shell-notice" role="alert">{t("signOutError")}</p>}
      <Outlet />
    </div>
  );
}
