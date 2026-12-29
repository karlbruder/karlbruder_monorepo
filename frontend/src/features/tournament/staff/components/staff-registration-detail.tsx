import { TournamentPageHeader } from "@/features/tournament/components/tournament-page-header";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import { StaffRegistrationUpgrades } from "@/features/tournament/staff/components/staff-registration-upgrades";
import { StaffRegistrationPayments } from "@/features/tournament/staff/components/staff-registration-payments";
import { RegistrationStatus } from "@/features/tournament/components/registration-status";
import { paymentLabelKeys } from "@/features/tournament/staff/utils/athlete-payment-labels";
import { StaffRegistrationEdit } from "@/features/tournament/staff/components/staff-registration-edit";
import {
  useStaffRegistrationDetail,
  useStaffRegistrationTournament,
  useStaffRegistrations,
} from "@/features/tournament/staff/hooks/use-staff-registrations";
import { routes } from "@/routes";

export function StaffRegistrationDetail({
  user,
  tournamentId,
  registrationNumber,
}: {
  user: User;
  tournamentId: string;
  registrationNumber: string;
}) {
  const { t } = useTranslation("staffAthletes");
  const { t: tCommon } = useTranslation("common");
  const { t: tRegistration } = useTranslation("registration");
  const details = useStaffRegistrationDetail(user.id, tournamentId, registrationNumber);
  const tournament = useStaffRegistrationTournament(user.id, tournamentId, true);
  const query = useStaffRegistrations(user.id, tournamentId, false);
  const record = details.data;

  return <section className="staff-record" key={registrationNumber} aria-labelledby="staff-record-title">
    <Link className="record-back" to={routes.staffTournamentAthletesHref(tournamentId)}>← {t("title")}</Link>
    <TournamentPageHeader eyebrow={tCommon("tournament")} title={t("manageRegistration")} id="staff-record-title">
      {record && <p><strong>{record.full_name}</strong><span>{record.registration_number}</span>{tournament.data?.name && <span>{tournament.data.name}</span>}</p>}
    </TournamentPageHeader>
    {(details.isPending || tournament.isPending) && <p role="status">{t("loadingRegistration")}</p>}
    {(details.isError || tournament.isError) && <p role="alert">{t("couldNotLoadRegistration")} <button type="button" onClick={() => { void details.refetch(); void tournament.refetch(); }}>{tCommon("retry")}</button></p>}
    {record && tournament.data && <>
      <section className="staff-record-panel record-overview">
        <h2>{t("summary")}</h2>
        <dl className="record-facts">
          <div><dt>{tCommon("registrationType")}</dt><dd>{record.product_name ?? tCommon("unavailable")}</dd></div>
          <div><dt>{t("participation")}</dt><dd><RegistrationStatus status={record.registration_status} /></dd></div>
          <div><dt>{tCommon("payment")}</dt><dd>{record.payment_status ? tRegistration(paymentLabelKeys[record.payment_status]) : tCommon("unavailable")}</dd></div>
        </dl>
        {record.parental_consent_required && record.registration_status !== "cancelled" && <p className="registration-notice" role="status">{t("parentalConsentMissing")}</p>}
        {record.product_description && <details className="record-description"><summary>{tCommon("description")}</summary><p>{record.product_description}</p></details>}
        <StaffRegistrationUpgrades registration={record} userId={user.id} onChanged={() => details.refetch({ throwOnError: true })} />
      </section>
      <StaffRegistrationPayments registration={record} userId={user.id} />
      <StaffRegistrationEdit registration={record} tournament={tournament.data} user={user} onSaved={() => { void details.refetch(); void query.refetch(); }} />
    </>}
  </section>;
}
