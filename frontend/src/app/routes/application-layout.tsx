import { NavLink, Outlet, useLocation, useNavigate, matchPath } from "react-router-dom";
import { ApplicationHeader } from "@/components/application-header";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { accountProfile } from "@/features/auth/utils/account-profile";
import { useLanguage } from "@/hooks/use-language";
import { useTranslation } from "react-i18next";
import { routes } from "@/routes";
import { useWorkspaceNavigation } from "@/app/routes/use-workspace-navigation";
import { useEffect, useRef, useState } from "react";
import { useUnsavedFormGuard } from "@/hooks/use-unsaved-form-guard";
import { PageHeaderContext, type PageBreadcrumb } from "@/components/page-header-context";
import { HeaderIcon } from "@/components/header-icon";

export function ApplicationLayout() {
  const { authReady, session, signOut, authError } = useAuthSession();
  const { language, locale, changeLanguage } = useLanguage();
  const { t } = useTranslation("navigation");
  const { t: tCommon } = useTranslation("common");
  const location = useLocation();
  const navigate = useNavigate();
  const user = authReady ? session?.user : undefined;
  const isAdmin = user?.app_metadata?.karlbruder_role === "admin";
  const latestUserId = useRef(user?.id);
  useEffect(() => { latestUserId.current = user?.id; }, [user?.id]);
  async function signOutToCatalog() {
    const accountId = user?.id;
    const result = await signOut();
    if (result !== "failed" && (!latestUserId.current || latestUserId.current === accountId)) {
      navigate(routes.tournaments, { replace: true, state: { signedOut: result === "success" } });
    }
  }
  const { workspace, admin, compact, isTournament } = useWorkspaceNavigation(user?.id, isAdmin, authReady);
  useUnsavedFormGuard(t("unsavedChanges"));
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const crumbs: PageBreadcrumb[] = [];
  const staffMatch = matchPath("/staff/tournaments/:tournamentId/*", location.pathname);
  const publicMatch = matchPath("/tournaments/:tournamentId/*", location.pathname);
  const tournamentId = staffMatch?.params.tournamentId ?? publicMatch?.params.tournamentId;
  const numericTournament = tournamentId && /^\d+$/.test(tournamentId);
  if (location.pathname.startsWith("/staff/tournaments")) {
    if (location.pathname !== routes.staffTournaments) crumbs.push({ label: t("administration"), href: routes.staffTournaments });
    if (numericTournament && location.pathname !== routes.staffTournamentHref(tournamentId)) {
      const discipline = new URLSearchParams(location.search).get("discipline");
      const suffix = discipline ? `?${new URLSearchParams({ discipline })}` : "";
      crumbs.push({ label: workspace?.label ?? t("tournamentContext"), href: routes.staffTournamentHref(tournamentId) + suffix });
      if (matchPath(routes.staffTournamentAthlete, location.pathname)) crumbs.push({ label: t("athletes"), href: routes.staffTournamentAthletesHref(tournamentId) + suffix });
    }
  } else if (numericTournament) {
    crumbs.push({ label: t("tournaments"), href: routes.tournaments });
    if (matchPath(routes.tournamentRegistration, location.pathname) || ["qualification", "finals", "results"].includes(new URLSearchParams(location.search).get("view") ?? "")) {
      const discipline = new URLSearchParams(location.search).get("discipline");
      crumbs.push({ label: workspace?.label ?? t("tournamentContext"), href: routes.tournamentHref(tournamentId) + (discipline ? `?${new URLSearchParams({ discipline })}` : "") });
    }
  }
  const signOutError = authError === "unableToSignYouOut" || authError === "unableToConfirmRemoteSignOut";
  const focusedAuth = location.pathname === routes.newPassword || (!user && [routes.signIn, routes.signUp, routes.recover, routes.checkEmail].some(path => path === location.pathname));
  const guestHeader = !user && !compact && !isTournament && location.pathname !== routes.tournaments;

  return (
    <div className={`application-shell${focusedAuth ? " application-shell-auth" : ""}${!compact ? `${guestHeader || focusedAuth ? " application-shell-guest" : ` application-shell-sidebar${sidebarCollapsed ? " sidebar-collapsed" : ""}`}` : ""}`} lang={locale}>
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
        account={user && !focusedAuth ? { ...accountProfile(user), onSignOut: signOutToCatalog } : undefined}
        drawerNavigation={<>
          {user && <NavLink to={routes.home} end title={t("home")} aria-label={t("home")}><HeaderIcon name="home" /><span>{t("home")}</span></NavLink>}
          {user && <NavLink to={routes.registrations} title={t("myRegistrations")} aria-label={t("myRegistrations")}><HeaderIcon name="registrations" /><span>{t("myRegistrations")}</span></NavLink>}
          <NavLink to={routes.tournaments} title={t("tournaments")} aria-label={t("tournaments")}><HeaderIcon name="tournaments" /><span>{t("tournaments")}</span></NavLink>
          {authReady && !user && <NavLink to={routes.signIn}><HeaderIcon name="arrow" />{t("signIn")}</NavLink>}
        </>}
        navigation={<>
          {user && <NavLink to={routes.home} end title={t("home")} aria-label={t("home")}><HeaderIcon name="home" /><span>{t("home")}</span></NavLink>}
          {user && <NavLink to={routes.registrations} title={t("myRegistrations")} aria-label={t("myRegistrations")}><HeaderIcon name="registrations" /><span>{t("myRegistrations")}</span></NavLink>}
          <NavLink to={routes.tournaments} title={t("tournaments")} aria-label={t("tournaments")}><HeaderIcon name="tournaments" /><span>{t("tournaments")}</span></NavLink>
          {isAdmin && (
            <NavLink to={routes.staffTournaments} title={t("administration")} aria-label={t("administration")} className={location.pathname.startsWith("/staff/") ? "current-section" : undefined}>
              <HeaderIcon name="administration" /><span>{t("administration")}</span>
            </NavLink>
          )}
          {authReady && !user && <NavLink to={routes.signIn} title={t("signIn")} aria-label={t("signIn")}><HeaderIcon name="arrow" /><span>{t("signIn")}</span></NavLink>}
        </>}
      />
      {signOutError && <p className="error-message shell-notice" role="alert">{tCommon(authError!)}</p>}
      <div className={`workspace-layout${workspace ? " workspace-layout-contextual" : ""}`}>
        <div className="workspace-content">
          {workspace && !isTournament && !location.pathname.startsWith("/staff/") && <p className="workspace-context">{workspace.label}{workspace.destinations.find(item => item.current) && <> / {workspace.destinations.find(item => item.current)?.label}</>}</p>}
          <PageHeaderContext.Provider value={crumbs}><Outlet /></PageHeaderContext.Provider>
        </div>
      </div>
    </div>
  );
}
