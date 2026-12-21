import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import type { RegistrationSummary, SummaryMetric } from "@/features/tournament/api/tournaments";
import { getOwnRegistration, getTournament, getRegistrationSummary, listStaffRegistrations } from "@/features/tournament/api/tournaments";
import { StaffAthleteTable } from "@/features/tournament/components/staff-athlete-table";
import { StaffRegistrationUpgrades } from "@/features/tournament/components/staff-registration-upgrades";
import { StaffRegistrationPayments } from "@/features/tournament/components/staff-registration-payments";
import { RegistrationStatus } from "@/features/tournament/components/registration-status";
import { paymentLabelKeys } from "@/features/tournament/utils/athlete-payment-labels";
import { RegistrationEdit } from "@/features/tournament/components/registration-edit";
import "@/features/tournament/components/tournament-registration.css";
import "@/features/tournament/components/staff-registration-detail.css";
import { useLanguage } from "@/hooks/use-language";
import { routes } from "@/app/routes";

export function StaffAthletesRoute() {
  const { tournamentId = "", registrationNumber } = useParams();
  const { session } = useAuthSession();
  const { t } = useTranslation("staffAthletes");
  const { t: tCommon } = useTranslation("common");
  const { t: tStaffNavigation } = useTranslation("staffNavigation");
  const { t: tRegistration } = useTranslation("registration");
  const query = useQuery({ queryKey: ["staff-registrations", session!.user.id, tournamentId], queryFn: ({ signal }) => listStaffRegistrations(session!.user.id, tournamentId, signal), refetchOnMount: "always", enabled: !registrationNumber });
  const totals = useQuery({ queryKey: ["staff-registration-totals", session!.user.id, tournamentId], queryFn: ({ signal }) => getRegistrationSummary(session!.user.id, tournamentId, signal), refetchOnMount: "always", enabled: !registrationNumber });
  const details = useQuery({
    queryKey: ["staff-registration", session!.user.id, tournamentId, registrationNumber],
    queryFn: ({ signal }) => getOwnRegistration(Number(tournamentId), registrationNumber!, session!.user.id, signal),
    enabled: !!registrationNumber,
  });
  const tournament = useQuery({
    queryKey: ["staff-registration-tournament", session!.user.id, tournamentId],
    queryFn: ({ signal }) => getTournament(Number(tournamentId), session!.user.id, signal),
    enabled: !!registrationNumber,
  });
  if (registrationNumber) {
    const record = details.data;
    return <section className="staff-record" key={registrationNumber} aria-labelledby="staff-record-title">
      <Link className="record-back" to={routes.staffTournamentAthletesHref(tournamentId)}>← {t("title")}</Link>
      <header className="record-heading">
        <h1 id="staff-record-title">{t("manageRegistration")}</h1>
        {record && <p><strong>{record.full_name}</strong><span>{record.registration_number}</span>{tournament.data?.name && <span>{tournament.data.name}</span>}</p>}
      </header>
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
          <StaffRegistrationUpgrades registration={record} userId={session!.user.id} onChanged={() => details.refetch({ throwOnError: true })} />
        </section>
        <StaffRegistrationPayments registration={record} userId={session!.user.id} />
        <RegistrationEdit staff registration={record} tournament={tournament.data} user={session!.user} onSaved={() => { void details.refetch(); void query.refetch(); }} />
      </>}
    </section>;
  }
  return (
    <section aria-labelledby="tournament-athletes-title">
      <Link to={routes.staffTournamentHref(tournamentId)}>← {tStaffNavigation("tournament")}</Link>
      <h1 id="tournament-athletes-title">{t("title")}</h1>
      {totals.isPending && <p role="status">{t("loadingSummary")}</p>}
      {totals.isError && <div role="alert"><p>{totals.data ? t("summaryOutdated") : t("summaryUnavailable")}</p><button type="button" onClick={() => void totals.refetch()}>{t("retrySummary")}</button></div>}
      {totals.data && <RegistrationSummaryPanel summary={totals.data} />}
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


function RegistrationSummaryPanel({ summary }: { summary: RegistrationSummary }) {
  const { locale } = useLanguage();
  const { t } = useTranslation("staffAthletes");
  const { t: tCommon } = useTranslation("common");
  const money = (metric: SummaryMetric) => `${new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(Number(metric.amount))}${metric.complete ? "" : t("incompleteAmount", { count: metric.missing_registration_count })}`;
  const rows = summary.products;
  const exempt = rows.filter(row => !row.consumes_capacity);
  const cells = (counts: RegistrationSummary["counts"], amounts: RegistrationSummary["money"]) => <><td>{counts.total}</td><td>{counts.confirmed}</td><td>{counts.cancelled}</td><td>{money(amounts.registration_prices)}</td><td>{Number(amounts.discounts.amount) === 0 ? money(amounts.discounts) : `−${money(amounts.discounts)}`}</td><td>{money(amounts.after_discounts)}</td><td>{money(amounts.received)}</td></>;
  return <section className="review-card" aria-labelledby="registration-summary-title">
    <h2 id="registration-summary-title">{t("tournamentSummary")}</h2>
    <p><strong>{t("totalRegistrations")}: {summary.counts.total}</strong> · {t("confirmed")}: {summary.counts.confirmed}</p>
    <p><strong>{t("competitorSeats")}: {summary.counts.occupied_seats} / {summary.capacity ?? t("unlimitedSeats")}</strong> · {t("available")}: {summary.remaining_seats ?? t("unlimited")}</p>
    <h3>{t("registrationsByProduct")}</h3>
    <div className="review-table-scroll" role="region" aria-label={t("productSummary")} aria-describedby="summary-scroll-hint" tabIndex={0}><table className="review-table registration-summary-table"><thead><tr><th>{t("product")}</th><th>Total</th><th>{t("confirmed")}</th><th>{t("cancelled")}</th><th>{t("registrationPrices")}</th><th>{t("discounts")}</th><th>{t("afterDiscounts")}</th><th>{t("received")}</th></tr></thead><tbody>
      {rows.map(row => <tr key={row.tournament_product_id ?? "unavailable"}><th scope="row">{row.name ?? tCommon("unavailable")}{!row.consumes_capacity && "*"}</th>{cells(row.counts, row.money)}</tr>)}
    </tbody><tfoot><tr><th scope="row">Total</th>{cells(summary.counts, summary.money)}</tr></tfoot></table></div>
    <p id="summary-scroll-hint" className="registration-summary-scroll-hint muted">{t("scrollHint")}</p>
    {exempt.length > 0 && <p className="muted">{exempt.length === 1 ? `* ${exempt[0].name ?? t("thisProduct")} ${t("doesNotOccupySlot")}` : t("productsDoNotOccupySlots")}</p>}
  </section>;
}
