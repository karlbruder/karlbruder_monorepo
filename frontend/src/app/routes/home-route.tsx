import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { HeaderIcon } from "@/components/header-icon";
import { ApplicationFooter } from "@/components/application-footer";
import { PageHeader } from "@/components/page-header";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { getTournaments } from "@/features/tournament/api/catalog-tournaments";
import { listPersonalRegistrations } from "@/features/tournament/api/personal-registrations";
import { RegistrationStatus } from "@/features/tournament/components/registration-status";
import { useLanguage } from "@/hooks/use-language";
import { routes } from "@/routes";
import "@/features/tournament/components/tournament-registration.css";
import "@/app/routes/home-route.css";

export default function HomeRoute() {
  const { session } = useAuthSession();
  const { locale } = useLanguage();
  const { t } = useTranslation("home");
  const { t: tNavigation } = useTranslation("navigation");
  const { t: tPersonal } = useTranslation("personalRegistrations");
  const { t: tCommon } = useTranslation("common");
  const userId = session!.user.id;
  const tournaments = useQuery({
    queryKey: ["catalog-tournaments", userId, session!.user.app_metadata?.karlbruder_role],
    queryFn: ({ signal }) => getTournaments(signal),
  });
  const registrations = useQuery({
    queryKey: ["personal-registrations", userId],
    queryFn: ({ signal }) => listPersonalRegistrations(userId, signal),
    refetchOnMount: "always",
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const ordered = [...(tournaments.data ?? [])].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at) || a.id - b.id);
  const next = ordered.find(event => Date.parse(event.ends_at ?? event.starts_at) >= now);
  const others = ordered.filter(event => event.id !== next?.id);
  const nextRegistrations = registrations.data?.filter(item => item.tournament_id === next?.id) ?? [];
  const otherRegistrations = registrations.data?.filter(item => item.tournament_id !== next?.id) ?? [];
  const formatDate = (date: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "America/Sao_Paulo" }).format(new Date(date));

  return <div className="application-page" lang={locale}>
    <main className="application-body home-dashboard">
      <PageHeader eyebrow={t("personalArea")} title={tNavigation("home")} />
      <section className="home-dashboard-section" aria-labelledby="home-next-title">
        <h2 id="home-next-title"><HeaderIcon name="matches" />{t("nextCompetition")}</h2>
        {tournaments.isPending && <p role="status">{t("loadingTournaments")}</p>}
        {tournaments.isError && <p role="alert">{t("couldNotLoadTournaments")} <button type="button" onClick={() => void tournaments.refetch()}>{tCommon("retry")}</button></p>}
        {tournaments.isSuccess && !next && <div className="home-dashboard-empty"><p>{t("noUpcomingCompetition")}</p><Link to={routes.tournaments}>{t("exploreTournaments")}</Link></div>}
        {next && <article className="home-dashboard-feature">
          <div><h3>{next.name}</h3><p>{formatDate(next.starts_at)}{next.location && <> · {next.location}</>}</p>
            <Link className="home-dashboard-link" to={routes.tournamentHref(next.id)}>{t("viewTournament")} <span aria-hidden="true">→</span></Link>
          </div>
          {nextRegistrations.length > 0 && <ul className="home-dashboard-feature-registrations">{nextRegistrations.map(item => <li key={item.registration_number}><RegistrationStatus status={item.registration_status} /> <Link to={routes.tournamentRegistrationHref(item.tournament_id, item.registration_number)}>{tPersonal("viewRegistration")}</Link></li>)}</ul>}
        </article>}
        {registrations.isPending && <p role="status">{tPersonal("loading")}</p>}
        {registrations.isError && <p role="alert">{tPersonal("couldNotLoad")} <button type="button" onClick={() => void registrations.refetch()}>{tCommon("retry")}</button></p>}
      </section>
      {tournaments.isSuccess && registrations.isSuccess && otherRegistrations.length > 0 && <section className="home-dashboard-section" aria-labelledby="home-registrations-title">
        <div className="home-dashboard-section-heading"><h2 id="home-registrations-title"><HeaderIcon name="registrations" />{tNavigation("myRegistrations")}</h2><Link to={routes.registrations}>{t("viewAllRegistrations")} <span aria-hidden="true">→</span></Link></div>
        <ul className="home-dashboard-list">{otherRegistrations.map(item => <li key={item.registration_number}><div><strong>{item.tournament_name}</strong><small>{item.registration_number}</small></div><RegistrationStatus status={item.registration_status} /><Link to={routes.tournamentRegistrationHref(item.tournament_id, item.registration_number)}>{tPersonal("viewRegistration")} <span aria-hidden="true">→</span></Link></li>)}</ul>
      </section>}
      {tournaments.isSuccess && others.length > 0 && <section className="home-dashboard-section" aria-labelledby="home-explore-title">
        <div className="home-dashboard-section-heading"><h2 id="home-explore-title"><HeaderIcon name="tournaments" />{t("exploreTournaments")}</h2><Link to={routes.tournaments}>{t("viewAllTournaments")} <span aria-hidden="true">→</span></Link></div>
        <ul className="home-dashboard-list">{others.slice(0, 3).map(event => <li key={event.id}><div><strong>{event.name}</strong><small>{formatDate(event.starts_at)}{event.location && <> · {event.location}</>}</small></div><Link to={routes.tournamentHref(event.id)}>{t("viewTournament")} <span aria-hidden="true">→</span></Link></li>)}</ul>
      </section>}
    </main>
    <ApplicationFooter />
  </div>;
}
