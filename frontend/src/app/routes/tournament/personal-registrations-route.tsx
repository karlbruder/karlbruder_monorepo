import { RegistrationNotice } from "@/features/tournament/components/registration-notice";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/page-header";
import { ApplicationFooter } from "@/components/application-footer";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { listPersonalRegistrations } from "@/features/tournament/api/personal-registrations";
import { useLanguage } from "@/hooks/use-language";
import { RegistrationStatus } from "@/features/tournament/components/registration-status";
import { routes } from "@/routes";

import "@/features/tournament/components/tournament-registration.css";
import "@/app/routes/tournament/personal-registrations-route.css";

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
      <main className="application-body personal-registrations-page">
        <PageHeader eyebrow={tHome("personalArea")} title={tNavigation("myRegistrations")}>
          <p>{t("followPayments")}</p>
        </PageHeader>
        {query.isPending && <RegistrationNotice role="status">{t("loading")}</RegistrationNotice>}
        {query.isError && <div className="error-message" role="alert">
          <p>{t("couldNotLoad")}</p>
          <button className="secondary-button" type="button" onClick={() => void query.refetch()}>{tCommon("retry")}</button>
        </div>}
        {query.data?.length === 0 && <section className="operational-empty">
          <h2>{t("emptyTitle")}</h2>
          <p>{t("emptyDescription")}</p>
          <Link className="secondary-link" to={routes.tournaments}>{t("exploreTournaments")}</Link>
        </section>}
        {query.data && query.data.length > 0 && (
          <ul className="personal-registration-list">
            {query.data.map(item => (
              <li key={item.registration_number}>
                <article className="personal-registration-card">
                  <div className="personal-registration-status"><RegistrationStatus status={item.registration_status} /></div>
                  <h2>{item.tournament_name}</h2>
                  <p className="personal-registration-number">{tCommon("registration")}: {item.registration_number}</p>
                  <p className="personal-registration-next">{t(nextStepKey(item.registration_status))}</p>
                  <Link className="personal-registration-link" to={routes.tournamentRegistrationHref(item.tournament_id, item.registration_number)}>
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
