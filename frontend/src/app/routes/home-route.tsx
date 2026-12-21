import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { accountProfile } from "@/features/auth/utils/account-profile";
import { useLanguage } from "@/hooks/use-language";
import { Link } from "react-router-dom";
import { ApplicationFooter } from "@/components/application-footer";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { getTournaments } from "@/features/brackets/api/brackets";
import { findMonomachiaTournament } from "@/features/brackets/utils/find-monomachia-tournament";
import { tournamentRegistrationPath } from "@/features/tournament/utils/tournament-registration-path";

export default function HomeRoute() {
  const { session } = useAuthSession();
  const { locale } = useLanguage();
  const { t } = useTranslation("home");
  const name = session ? accountProfile(session.user).name : undefined;
  const admin = session?.user.app_metadata?.karlbruder_role === "admin";
  const tournamentsQuery = useQuery({
    queryKey: ["brackets-tournaments", session?.user.id, session?.user.app_metadata?.karlbruder_role],
    queryFn: ({ signal }) => getTournaments(signal),
    enabled: Boolean(session),
  });
  const monomachia = findMonomachiaTournament(tournamentsQuery.data ?? []);
  const monomachiaRegistrationPath = monomachia ? tournamentRegistrationPath(monomachia.id) : undefined;

  return (
    <div className="application-page" lang={locale}>
      <main className="application-body home-body">
        <div className="page-intro">
          <p className="eyebrow">{t("personalArea")}</p>
          <h1>{name ? t("greeting", { name }) : t("welcome")}</h1>
        </div>
        <div className="home-layout">
          <section aria-labelledby="home-registration-title">
            <p className="eyebrow">{t("yourTournament")}</p>
            <h2 id="home-registration-title">{t("registration")}</h2>
            <p className="muted">{t("registrationDescription")}</p>
            <article className="home-registration">
              <p className="eyebrow">Monomachia</p>
              <h3>{t("monomachiaRegistration")}</h3>
              {tournamentsQuery.isPending && <p className="muted" role="status">{t("loadingMonomachia")}</p>}
              {tournamentsQuery.isError && <p className="muted" role="alert">{t("couldNotLoadMonomachia")}</p>}
              {monomachiaRegistrationPath && (
                <Link to={monomachiaRegistrationPath} className="screen-link">{t("monomachiaRegistration")} <span aria-hidden="true">→</span></Link>
              )}
              {tournamentsQuery.isSuccess && !monomachiaRegistrationPath && (
                <p className="muted">{t("monomachiaUnavailable")}</p>
              )}
            </article>
          </section>
          {admin && (
            <aside className="home-shortcuts">
              <p className="eyebrow">{t("adminOnly")}</p>
              <h2>{t("guild")}</h2>
              <Link className="shortcut-link" to="/staff/tournaments" aria-label={t("guildPanel")}>
                <span><strong>{t("guildPanel")}</strong><small>{t("guildDescription")}</small></span><span aria-hidden="true">→</span>
              </Link>
            </aside>
          )}
        </div>
      </main>
      <ApplicationFooter />
    </div>
  );
}
