import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { routes } from "@/routes";
import type { ReactNode } from "react";
import { ApplicationFooter } from "@/components/application-footer";
import { useLanguage } from "@/hooks/use-language";
import "@/features/auth/components/account-auth.css";

type Props = {
  title: string;
  subtitle: string;
  showTournamentRegistrationMessage?: boolean;
  children: ReactNode;
};

export function AuthPageFrame({
  title,
  subtitle,
  showTournamentRegistrationMessage = false,
  children,
}: Props) {
  const { t } = useTranslation("common");
  const { t: tHome } = useTranslation("home");
  const { locale } = useLanguage();

  return (
    <div className="account-auth-page" lang={locale}>
      <main className="account-auth-main">
        <div className="account-auth-layout">
          <h1 className="visually-hidden">{title}</h1>
          <section className="account-auth-story">
            <p className="account-auth-overline">{t("yourNextExperience")}</p>
            <h2>{t("accountWelcomeTagline")}</h2>
            <p>{t("accountTournamentOverview")}</p>
          </section>
          <section className="account-auth-form-panel" aria-labelledby="account-auth-form-title">
            <p className="account-auth-overline">{t("account")}</p>
            <h2 id="account-auth-form-title">{subtitle}</h2>
            {showTournamentRegistrationMessage && <p className="account-auth-muted">{t("continuingTournamentRegistration")}</p>}
            {children}
            <Link className="account-auth-explore" to={routes.tournaments}>{tHome("exploreTournaments")} <span aria-hidden="true">→</span></Link>
          </section>
        </div>
      </main>
      <ApplicationFooter />
    </div>
  );
}

