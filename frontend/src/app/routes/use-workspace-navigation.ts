import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { matchPath, useLocation } from "react-router-dom";
import type { WorkspaceDestination, WorkspaceNavigation } from "@/components/workspace-navigation";
import { getTournament } from "@/features/tournament/api/tournament-event";
import { publicCompetitionOpen } from "@/features/tournament/utils/competition-visibility";
import { routes } from "@/routes";

export function useWorkspaceNavigation(userId: string | undefined, isAdmin: boolean, authReady = true) {
  const location = useLocation();
  const { t } = useTranslation(["navigation", "staffNavigation", "bracket", "common"]);
  const staffMatch = matchPath("/staff/tournaments/:tournamentId/*", location.pathname);
  const publicMatch = matchPath("/tournaments/:tournamentId/*", location.pathname);
  const staffId = staffMatch?.params.tournamentId;
  const publicId = publicMatch?.params.tournamentId;
  const staffTournament = !!staffId && /^\d+$/.test(staffId) && Number(staffId) > 0;
  const publicTournament = !!publicId && /^\d+$/.test(publicId) && Number(publicId) > 0;
  const compact = !!matchPath(routes.tournamentMatch, location.pathname) || !!matchPath(routes.staffTournamentMatch, location.pathname);
  const eventId = staffTournament ? staffId : publicId;
  const registration = !!matchPath(routes.tournamentRegistration, location.pathname);
  const registrationParams = new URLSearchParams(location.search);
  const registrationNumber = registrationParams.get("registration_number");
  const validRegistration = !registration || registrationParams.getAll("registration_number").length <= 1 && (registrationNumber === null || !!registrationNumber.trim());
  const mayLoadRegistration = !registration || validRegistration && (!registrationNumber || !!userId && authReady);
  const event = useQuery({
    queryKey: ["tournaments", Number(eventId), "registration-entry", userId ?? "guest"],
    queryFn: ({ signal }) => getTournament(Number(eventId), userId, signal),
    enabled: (publicTournament && mayLoadRegistration || staffTournament && isAdmin) && !compact,
  });
  const admin: WorkspaceDestination[] = [
    { href: routes.staffTournaments, icon: "tournaments", label: t("tournaments", { ns: "staffNavigation" }), current: location.pathname === routes.staffTournaments },
    { href: routes.staffProducts, icon: "products", label: t("products", { ns: "staffNavigation" }), current: location.pathname.startsWith(routes.staffProducts) },
    { href: routes.staffPaymentReviews, icon: "payments", label: t("payments", { ns: "staffNavigation" }), current: location.pathname.startsWith(routes.staffPaymentReviews) },
    { href: routes.staffUpgradeRequests, icon: "documents", label: t("registrationChanges", { ns: "staffNavigation" }), current: location.pathname.startsWith(routes.staffUpgradeRequests) },
    { href: routes.staffRefunds, icon: "payments", label: t("refunds", { ns: "common" }), current: location.pathname.startsWith(routes.staffRefunds) },
    { href: routes.staffUsers, icon: "athletes", label: t("userAccounts", { ns: "staffNavigation" }), current: location.pathname.startsWith(routes.staffUsers) },
  ];
  let workspace: WorkspaceNavigation | undefined;
  if (!compact && isAdmin && location.pathname.startsWith("/staff/")) {
    if (staffTournament) {
      const id = staffId!;
      const path = location.pathname;
      const discipline = new URLSearchParams(location.search).get("discipline");
      const contextual = (href: string) => `${href}${discipline ? `?${new URLSearchParams({ discipline })}` : ""}`;
      workspace = {
        label: event.data?.name ?? t("tournament", { ns: "staffNavigation" }),
        context: t("tournamentAdministration"),
        destinations: [
          { href: contextual(routes.staffTournamentHref(id)), icon: "settings", label: t("settings"), current: path === routes.staffTournamentHref(id) },
          { href: contextual(routes.staffTournamentAthletesHref(id)), icon: "athletes", label: t("athletes"), current: path.startsWith(routes.staffTournamentAthletesHref(id)) },
          { href: contextual(routes.staffTournamentWaitlistHref(id)), icon: "waitlist", label: t("waitlist"), current: path === routes.staffTournamentWaitlistHref(id) },
          { href: contextual(routes.staffTournamentMessagingHref(id)), icon: "communication", label: t("communication"), current: path === routes.staffTournamentMessagingHref(id) },
          { href: contextual(routes.staffTournamentBracketHref(id)), icon: "matches", label: t("matches"), current: path === routes.staffTournamentBracketHref(id) },
        ],
        transitions: [
          { href: routes.staffTournaments, label: t("administrationMenu") },
          { href: routes.tournaments, label: t("allTournaments") },
          { href: contextual(routes.tournamentHref(id)), label: t("publicTournament") },
        ],
      };
    } else workspace = { label: t("administration"), destinations: admin, transitions: [] };
  } else if (!compact && publicTournament && (event.data || registration && validRegistration && !mayLoadRegistration)) {
    const id = Number(publicId);
    const base = routes.tournamentHref(id);
    const params = new URLSearchParams(location.search);
    const view = params.get("view");
    const discipline = params.get("discipline");
    const contextual = (href: string) => `${href}${discipline ? `?${new URLSearchParams({ discipline })}` : ""}`;
    const registration = location.pathname === routes.tournamentRegistrationHref(id);
    const makeView = (next: string) => {
      const query = new URLSearchParams();
      query.set("view", next);
      if (discipline) query.set("discipline", discipline);
      return `${base}?${query}`;
    };
    const competitionOpen = publicCompetitionOpen(event.data);
    const currentView = competitionOpen ? view : null;
    workspace = {
      label: event.data?.name ?? t("tournament", { ns: "staffNavigation" }),
      context: t("tournamentContext"),
      destinations: [
        { href: contextual(base), icon: "overview", label: t("overview"), current: !registration && !currentView },
        { href: contextual(routes.tournamentRegistrationHref(id)), icon: "registrations", label: t("registration"), current: registration },
        ...(competitionOpen ? [
          { href: makeView("qualification"), icon: "matches" as const, label: t("qualificationPhase", { ns: "bracket" }), current: !registration && view === "qualification" },
          { href: makeView("finals"), icon: "matches" as const, label: t("finalPhase", { ns: "bracket" }), current: !registration && view === "finals" },
          { href: makeView("results"), icon: "results" as const, label: t("finalStandings", { ns: "bracket" }), current: !registration && view === "results" },
        ] : []),
      ],
      transitions: [
        { href: routes.tournaments, label: t("allTournaments") },
        ...(isAdmin ? [{ href: contextual(routes.staffTournamentHref(id)), label: t("administerTournament") }] : []),
      ],
    };
  }
  return { workspace, admin, compact, isTournament: staffTournament || publicTournament };
}
