import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { routes } from "@/routes";
import type { ReactNode } from "react";
import { ApplicationFooter } from "@/components/application-footer";
import { useLanguage } from "@/hooks/use-language";
import guildLogo from "@/components/assets/guild-logo.png";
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
            <Link className="account-auth-brand" to={routes.tournaments} aria-label="Karlbrüder">
              <img src={guildLogo} alt="" />
            </Link>
            <div className="account-auth-motto">
              <p lang="la" className="account-auth-latin">Per ferrum, veritas.<br />Per dolorem, doctrina.</p>
              <p className="account-auth-translation">{t("guildMotto")}</p>
            </div>
          </section>
          <section className="account-auth-form-panel" aria-labelledby="account-auth-form-title">
            <div className="account-auth-form-content">
            <p className="account-auth-overline">{t("account")}</p>
            <h2 id="account-auth-form-title">{subtitle}</h2>
            {showTournamentRegistrationMessage && <p className="account-auth-muted">{t("continuingTournamentRegistration")}</p>}
            {children}
            <Link className="account-auth-explore" to={routes.tournaments}>{tHome("exploreTournaments")} <span aria-hidden="true">→</span></Link>
            </div>
          </section>
        </div>
      </main>
      <ApplicationFooter />
    </div>
  );
}

