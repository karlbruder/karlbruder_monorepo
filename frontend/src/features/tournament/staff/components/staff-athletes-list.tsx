import { TournamentPageHeader } from "@/features/tournament/components/tournament-page-header";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { StaffAthleteTable } from "@/features/tournament/staff/components/staff-athlete-table";
import { StaffRegistrationSummary } from "@/features/tournament/staff/components/staff-registration-summary";
import {
  useStaffRegistrationTotals,
  useStaffRegistrations,
} from "@/features/tournament/staff/hooks/use-staff-registrations";
import { routes } from "@/routes";

export function StaffAthletesList({ userId, tournamentId }: { userId: string; tournamentId: string }) {
  const { t } = useTranslation("staffAthletes");
  const { t: tCommon } = useTranslation("common");
  const { t: tStaffNavigation } = useTranslation("staffNavigation");
  const query = useStaffRegistrations(userId, tournamentId);
  const totals = useStaffRegistrationTotals(userId, tournamentId);

  return (
    <section aria-labelledby="tournament-athletes-title">
      <Link to={routes.staffTournamentHref(tournamentId)}>← {tStaffNavigation("tournament")}</Link>
      <TournamentPageHeader eyebrow={tStaffNavigation("tournament")} title={t("title")} id="tournament-athletes-title" />
      {totals.isPending && <p role="status">{t("loadingSummary")}</p>}
      {totals.isError && <div role="alert"><p>{totals.data ? t("summaryOutdated") : t("summaryUnavailable")}</p><button type="button" onClick={() => void totals.refetch()}>{t("retrySummary")}</button></div>}
      {totals.data && <StaffRegistrationSummary summary={totals.data} />}
      {query.isPending && <p role="status">{t("loadingAthletes")}</p>}
      {query.isError && <p role="alert">{t("couldNotLoadAthletes")} <button type="button" onClick={() => void query.refetch()}>{tCommon("retry")}</button></p>}
      {query.data && (
        <>
          <p className="muted">{t("findRegistration")}</p>
          <StaffAthleteTable registrations={query.data} renderRegistrationAction={number => <Link className="secondary-button" to={routes.staffTournamentAthleteHref(tournamentId, number)}>{t("manageRegistration")}</Link>} />
        </>
      )}
    </section>
  );
}
