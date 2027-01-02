import { ReviewTableRegion } from "@/features/tournament/staff/components/review-table-region";
import { disciplineLabelKeys } from "@/features/tournament/staff/utils/discipline-labels";
import { useTranslation } from "react-i18next";
import { useLanguage } from "@/hooks/use-language";
import type { RegistrationSummary, SummaryMetric } from "@/features/tournament/api/schemas";

export function StaffRegistrationSummary({ summary }: { summary: RegistrationSummary }) {
  const { locale } = useLanguage();
  const { t } = useTranslation("staffAthletes");
  const { t: tCommon } = useTranslation("common");
  const money = (metric: SummaryMetric) => `${new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(Number(metric.amount))}${metric.complete ? "" : t("incompleteAmount", { count: metric.missing_registration_count })}`;
  const rows = summary.products;
  const { t: tStaff } = useTranslation("staffTournament");
  const exempt = rows.filter(row => !row.consumes_capacity);
  const cells = (counts: RegistrationSummary["counts"], amounts: RegistrationSummary["money"]) => <><td>{counts.total}</td><td>{counts.confirmed}</td><td>{counts.cancelled}</td><td>{money(amounts.registration_prices)}</td><td>{Number(amounts.discounts.amount) === 0 ? money(amounts.discounts) : `−${money(amounts.discounts)}`}</td><td>{money(amounts.after_discounts)}</td><td>{money(amounts.received)}</td></>;
  return <section className="review-card" aria-labelledby="registration-summary-title">
    <h2 id="registration-summary-title">{t("tournamentSummary")}</h2>
    <p><strong>{t("totalRegistrations")}: {summary.counts.total}</strong> · {t("confirmed")}: {summary.counts.confirmed}</p>
    {summary.disciplines.map(({ id, discipline, occupied, capacity }) =>
      <p key={id}><strong>{summary.disciplines.length > 1 && tStaff(disciplineLabelKeys[discipline]) + " · "}{t("competitorSeats")}: {occupied} / {capacity ?? t("unlimitedSeats")}</strong> · {t("available")}: {capacity === null ? t("unlimited") : capacity - occupied}</p>)}
    <h3>{t("registrationsByProduct")}</h3>
    <ReviewTableRegion label={t("productSummary")} describedBy="summary-scroll-hint"><table className="review-table registration-summary-table"><thead><tr><th>{t("product")}</th><th>Total</th><th>{t("confirmed")}</th><th>{t("cancelled")}</th><th>{t("registrationPrices")}</th><th>{t("discounts")}</th><th>{t("afterDiscounts")}</th><th>{t("received")}</th></tr></thead><tbody>
      {rows.map(row => <tr key={row.tournament_product_id ?? "unavailable"}><th scope="row">{row.name ?? tCommon("unavailable")}{!row.consumes_capacity && "*"}</th>{cells(row.counts, row.money)}</tr>)}
    </tbody><tfoot><tr><th scope="row">Total</th>{cells(summary.counts, summary.money)}</tr></tfoot></table></ReviewTableRegion>
    <p id="summary-scroll-hint" className="registration-summary-scroll-hint muted">{t("scrollHint")}</p>
    {exempt.length > 0 && <p className="muted">{exempt.length === 1 ? `* ${exempt[0].name ?? t("thisProduct")} ${t("doesNotOccupySlot")}` : t("productsDoNotOccupySlots")}</p>}
  </section>;
}
