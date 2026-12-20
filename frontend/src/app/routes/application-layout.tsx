import { NavLink, Outlet, useLocation } from "react-router-dom";
import { ApplicationHeader } from "@/components/application-header";
import { accountRoutes } from "@/config/account-routes";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { accountProfile } from "@/features/auth/utils/account-profile";
import { useLanguage } from "@/hooks/use-language";
import { useTranslation } from "react-i18next";
import "./application-navigation.css";

export function ApplicationLayout() {
  const { authReady, session, signOut, authError } = useAuthSession();
  const { language, changeLanguage } = useLanguage();
  const { t } = useTranslation("navigation", { lng: language });
  const location = useLocation();
  const user = authReady ? session?.user : undefined;
  const en = language === "en";
  const signOutError = authError === "Não foi possível sair. Tente novamente.";

  return (
    <div className="application-shell" lang={en ? "en-US" : "pt-BR"}>
      <ApplicationHeader
        language={language}
        onLanguageChange={changeLanguage}
        routeKey={location.key}
        account={user ? { ...accountProfile(user), onSignOut: signOut } : undefined}
        navigation={<>
          {user && <NavLink to="/" end>{t("home")}</NavLink>}
          <div className="nav-dropdown">
            <button
              type="button"
              className="nav-dropdown-trigger"
            >
              Monomachia
              <span className="nav-dropdown-arrow">▾</span>
            </button>

            <div className="nav-dropdown-menu">
              <NavLink to="/tournaments/registration">
                {t("registration")}
              </NavLink>

              {user && (
                <NavLink to="/registrations">
                  {t("myRegistrations")}
                </NavLink>
              )}
            </div>
          </div>

          <NavLink to="/tournaments">
            {t("tournamentBrackets")}
          </NavLink>
          {user?.app_metadata?.karlbruder_role === "admin" && (
            <NavLink to="/staff/tournaments" className={location.pathname.startsWith("/staff/") ? "current-section" : undefined}>
              {t("administration")}
            </NavLink>
          )}
          {authReady && !user && <NavLink to={accountRoutes.signIn}>{t("signIn")}</NavLink>}
        </>}
      />
      {signOutError && <p className="error-message shell-notice" role="alert">{t("signOutError")}</p>}
      <Outlet />
    </div>
  );
}
