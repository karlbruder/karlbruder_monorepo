import { RegistrationNotice } from "@/features/tournament/components/registration-notice";
import { ReviewTableRegion } from "@/features/tournament/staff/components/review-table-region";
import { useTranslation } from "react-i18next";
import { useId, useState, type ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import { RegistrationStatus } from "@/features/tournament/components/registration-status";
import { TagPills } from "@/features/tournament/components/tag-pills";
import "@/features/tournament/staff/components/staff-athlete-table.css";

import { paymentLabelKeys } from "@/features/tournament/staff/utils/athlete-payment-labels";
import type { StaffRegistrationSummary } from "@/features/tournament/api/schemas";

type SortColumn = "name" | "number" | "product" | "payment" | "tags";

export function StaffAthleteTable({ registrations, renderRegistrationAction }: {
  registrations: StaffRegistrationSummary[];
  renderRegistrationAction: (number: string) => ReactNode;
}) {
  const { t } = useTranslation("registration");
  const { t: tCommon } = useTranslation("common");
  const { t: tStaffAthletes } = useTranslation("staffAthletes");
  const { locale } = useLanguage();
  const id = useId();
  const [search, setSearch] = useState("");
  const [product, setProduct] = useState("all");
  const [payment, setPayment] = useState("all");
  const [sort, setSort] = useState<{ column: SortColumn; direction: "ascending" | "descending" }>({ column: "name", direction: "ascending" });
  const term = search.trim().toLocaleLowerCase();
  const products = [...new Set(registrations.map(item => item.product_name))].sort((a, b) => (a ?? "").localeCompare(b ?? "", locale));
  const matches = registrations.filter(item =>
    (product === "all" || JSON.stringify(item.product_name) === product)
    && (payment === "all" || (item.payment_status ?? "unavailable") === payment)
    && (`${item.full_name} ${item.social_name ?? ""} ${item.registration_number}`.toLocaleLowerCase().includes(term)
      || item.tags.some(tag => tag.name.toLocaleLowerCase().includes(term))),
  ).sort((a, b) => {
    function value(item: StaffRegistrationSummary): string | null {
      switch (sort.column) {
        case "name": return item.social_name || item.full_name;
        case "number": return item.registration_number;
        case "product": return item.product_name;
        case "payment": return item.payment_status ? t(paymentLabelKeys[item.payment_status]) : null;
        case "tags": return item.tags.map(tag => tag.name).sort((x, y) => x.localeCompare(y, locale)).join(", ") || null;
      }
    }
    const left = value(a), right = value(b);
    if (left === null && right !== null) return 1;
    if (right === null && left !== null) return -1;
    const comparison = (left ?? "").localeCompare(right ?? "", locale, { numeric: true });
    return comparison * (sort.direction === "ascending" ? 1 : -1)
      || a.registration_number.localeCompare(b.registration_number, locale, { numeric: true });
  });
  function header(column: SortColumn, label: string) {
    const active = sort.column === column;
    return <th scope="col" aria-sort={active ? sort.direction : "none"}>
      <button type="button" className="athlete-sort-button" onClick={() => setSort({ column, direction: active && sort.direction === "ascending" ? "descending" : "ascending" })}>
        {label}
        <svg className="athlete-sort-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="m4 6 4-4 4 4" opacity={active && sort.direction === "ascending" ? 1 : .35} />
          <path d="m4 10 4 4 4-4" opacity={active && sort.direction === "descending" ? 1 : .35} />
        </svg>
      </button>
    </th>;
  }
  const filtered = Boolean(search || product !== "all" || payment !== "all");
  function clearFilters() { setSearch(""); setProduct("all"); setPayment("all"); }

  return <section className="athlete-directory" aria-label={t("athleteRegistrations")}>
    <div className="athlete-table-filters">
      <label className="athlete-table-search">
        {t("searchAthletes")}
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <div className="athlete-table-field"><label htmlFor={`${id}-type`}>{tCommon("registrationType")}</label>
        <select id={`${id}-type`} value={product} onChange={event => setProduct(event.target.value)}>
          <option value="all">{t("allRegistrationTypes")}</option>
          {products.map(name => <option key={JSON.stringify(name)} value={JSON.stringify(name)}>{name ?? tCommon("unavailable")}</option>)}
        </select>
      </div>
      <div className="athlete-table-field"><label htmlFor={`${id}-payment`}>{t("paymentStatus")}</label>
        <select id={`${id}-payment`} value={payment} onChange={event => setPayment(event.target.value)}>
          <option value="all">{t("allPaymentStatuses")}</option>
          {Object.entries(paymentLabelKeys).map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
          {registrations.some(item => !item.payment_status) && <option value="unavailable">{t("paymentUnavailable")}</option>}
        </select>
      </div>
      <button type="button" className="athlete-clear-filters" disabled={!filtered} onClick={clearFilters}>{t("clearFilters")}</button>
    </div>
    <div className="athlete-table-toolbar">
      <p role="status">{t("showingRegistrations", { shown: matches.length, total: registrations.length })}</p>

    </div>
    {matches.length === 0 ? <div className="operational-empty">
      <p>{registrations.length === 0 ? t("noRegistrationsFound") : t("noAthletesMatchSearch")}</p>
      {filtered && <button type="button" onClick={clearFilters}>{t("showAllRegistrations")}</button>}
    </div> : <>
      <ReviewTableRegion label={t("athleteTable")} describedBy={`${id}-scroll-hint`}>
        <table className="review-table athlete-table">
          <thead><tr>
            {header("name", tCommon("athlete"))}
            {header("number", tCommon("registration"))}
            {header("product", tCommon("registrationType"))}
            {header("payment", tCommon("payment"))}
            {header("tags", "Tags")}
            <th scope="col">{tCommon("action")}</th>
          </tr></thead>
          <tbody>{matches.map(item => <tr key={item.registration_number}>
            <th scope="row">{item.social_name || item.full_name}</th>
            <td><strong>{item.registration_number}</strong>
              <div className="review-table-status"><RegistrationStatus status={item.registration_status} /></div>
              {item.parental_consent_required && <RegistrationNotice role="status">{tStaffAthletes("parentalConsentMissing")}</RegistrationNotice>}
            </td>
            <td>{item.product_name ?? tCommon("unavailable")}</td>
            <td><span className={`athlete-payment athlete-payment-${item.payment_status ?? "unavailable"}`}>{item.payment_status ? t(paymentLabelKeys[item.payment_status]) : t("paymentUnavailable")}</span></td>
            <td><TagPills tags={item.tags} /></td>
            <td>{renderRegistrationAction(item.registration_number)}</td>
          </tr>)}</tbody>
        </table>
      </ReviewTableRegion>
      <p className="athlete-table-scroll-hint muted" id={`${id}-scroll-hint`}>{t("scrollAthleteTable")}</p>
    </>}
  </section>;
}
