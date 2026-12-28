import { NavLink, Outlet, useLocation } from "react-router-dom";
import { ApplicationHeader } from "@/components/application-header";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { accountProfile } from "@/features/auth/utils/account-profile";
import { useLanguage } from "@/hooks/use-language";
import { useTranslation } from "react-i18next";
import { routes } from "@/routes";
import { WorkspaceNavigationLinks } from "@/components/workspace-navigation";
import { useWorkspaceNavigation } from "@/app/routes/use-workspace-navigation";
import { useState } from "react";
import { useUnsavedFormGuard } from "@/hooks/use-unsaved-form-guard";

export function ApplicationLayout() {
  const { authReady, session, signOut, authError } = useAuthSession();
  const { language, locale, changeLanguage } = useLanguage();
  const { t } = useTranslation("navigation");
  const location = useLocation();
  const user = authReady ? session?.user : undefined;
  const isAdmin = user?.app_metadata?.karlbruder_role === "admin";
  const { workspace, admin, compact, isTournament } = useWorkspaceNavigation(user?.id, isAdmin, authReady);
  useUnsavedFormGuard(t("unsavedChanges"));
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const signOutError = authError === "unableToSignYouOut";

  return (
    <div className="application-shell" lang={locale}>
      <ApplicationHeader
        compact={compact}
        language={language}
        onLanguageChange={changeLanguage}
        routeKey={location.key}
        workspace={workspace}
        administration={isAdmin ? admin : []}
        tournamentContext={isTournament}
        sidebarExpanded={!sidebarCollapsed}
        onSidebarToggle={() => setSidebarCollapsed(value => !value)}
        account={user ? { ...accountProfile(user), onSignOut: signOut } : undefined}
        drawerNavigation={<>
          {user && <NavLink to={routes.home} end>{t("home")}</NavLink>}
          {user && <NavLink to={routes.registrations}>{t("myRegistrations")}</NavLink>}
          <NavLink to={routes.tournaments}>{t("tournaments")}</NavLink>
          {authReady && !user && <NavLink to={routes.signIn}>{t("signIn")}</NavLink>}
        </>}
        navigation={<>
          {user && <NavLink to={routes.home} end>{t("home")}</NavLink>}
          {user && <NavLink to={routes.registrations}>{t("myRegistrations")}</NavLink>}
          <NavLink to={routes.tournaments}>{t("tournaments")}</NavLink>
          {isAdmin && (
            <NavLink to={routes.staffTournaments} className={location.pathname.startsWith("/staff/") ? "current-section" : undefined}>
              {t("administration")}
            </NavLink>
          )}
          {authReady && !user && <NavLink to={routes.signIn}>{t("signIn")}</NavLink>}
        </>}
      />
      {signOutError && <p className="error-message shell-notice" role="alert">{t("signOutError")}</p>}
      <div className={`workspace-layout${workspace ? " workspace-layout-contextual" : ""}`}>
        {workspace && <aside className="workspace-sidebar" id="workspace-sidebar" hidden={sidebarCollapsed}><nav aria-label={workspace.label}><WorkspaceNavigationLinks workspace={workspace} /></nav></aside>}
        <div className="workspace-content">
          {workspace && <p className="workspace-context">{workspace.label}{workspace.destinations.find(item => item.current) && <> / {workspace.destinations.find(item => item.current)?.label}</>}</p>}
          <Outlet />
        </div>
      </div>
    </div>
  );
}
