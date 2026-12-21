import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ApplicationFooter } from "@/components/application-footer";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { listPersonalRegistrations } from "@/features/tournament/api/tournaments";
import { useLanguage } from "@/hooks/use-language";
import { RegistrationStatus } from "@/features/tournament/components/registration-status";
import { tournamentRegistrationPath } from "@/features/tournament/utils/tournament-registration-path";
import "@/features/tournament/components/tournament-registration.css";

function nextStepKey(status: string) {
  switch (status) {
    case "awaiting_payment": return "submitProof";
    case "awaiting_payment_confirmation": return "proofUnderReview";
    case "confirmed": return "participationConfirmed";
    case "waitlist": return "waitlisted";
    case "cancelled": return "cancelled";
    default: return "openForDetails";
  }
}

export function PersonalRegistrationsRoute() {
  const { session } = useAuthSession();
  const { locale } = useLanguage();
  const { t } = useTranslation("personalRegistrations");
  const { t: tCommon } = useTranslation("common");
  const { t: tHome } = useTranslation("home");
  const { t: tNavigation } = useTranslation("navigation");
  const query = useQuery({ queryKey: ["personal-registrations", session!.user.id], queryFn: ({ signal }) => listPersonalRegistrations(session!.user.id, signal), refetchOnMount: "always" });
  return (
    <div className="application-page" lang={locale}>
      <main className="application-body">
        <div className="page-intro">
          <p className="eyebrow">{tHome("personalArea")}</p>
          <h1>{tNavigation("myRegistrations")}</h1>
          <p className="muted">{t("followPayments")}</p>
        </div>
        {query.isPending && <p className="registration-notice" role="status">{t("loading")}</p>}
        {query.isError && <div className="error-message" role="alert">
          <p>{t("couldNotLoad")}</p>
          <button className="secondary-button" type="button" onClick={() => void query.refetch()}>{tCommon("retry")}</button>
        </div>}
        {query.data?.length === 0 && <section className="operational-empty">
          <h2>{t("emptyTitle")}</h2>
          <p>{t("emptyDescription")}</p>
          <Link className="secondary-link" to="/tournaments">{t("exploreTournaments")}</Link>
        </section>}
        {query.data && query.data.length > 0 && (
          <ul className="home-registrations">
            {query.data.map(item => (
              <li key={item.registration_number}>
                <article className="home-registration">
                  <div className="home-registration-heading">
                    <p className="eyebrow">{item.registration_number}</p>
                    <RegistrationStatus status={item.registration_status} />
                  </div>
                  <h2>{item.tournament_name}</h2>
                  <p className="home-next">{t(nextStepKey(item.registration_status))}</p>
                  <Link className="screen-link" to={tournamentRegistrationPath(item.tournament_id, item.registration_number)}>
                    {t("viewRegistration")} <span aria-hidden="true">→</span>
                  </Link>
                </article>
              </li>
            ))}
          </ul>
        )}
      </main>
      <ApplicationFooter />
    </div>
  );
}
