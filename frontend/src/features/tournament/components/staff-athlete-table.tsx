import { useId, useState, type ReactNode } from "react";
import type { AthletePaymentStatus, StaffRegistrationSummary } from "@/features/tournament/api/tournaments";
import { RegistrationStatus } from "@/features/tournament/components/registration-status";
import { TagPills } from "@/features/tournament/components/tournament-tags";
import type { AppLanguage } from "@/utils/app-copy";
import "@/features/tournament/components/staff-athlete-table.css";

const paymentLabels: Record<AthletePaymentStatus, { pt: string; en: string }> = {
  awaiting_payment: { pt: "Aguardando pagamento", en: "Awaiting payment" },
  awaiting_payment_confirmation: { pt: "Em análise", en: "Under review" },
  proof_rejected: { pt: "Novo comprovante necessário", en: "New proof needed" },
  confirmed: { pt: "Pagamento confirmado", en: "Payment confirmed" },
  awaiting_refund: { pt: "Reembolso pendente", en: "Refund pending" },
  refunded: { pt: "Reembolsado", en: "Refunded" },
};

type SortColumn = "name" | "number" | "product" | "payment" | "tags";

export function StaffAthleteTable({ registrations, language, renderRegistrationAction }: {
  registrations: StaffRegistrationSummary[];
  language: AppLanguage;
  renderRegistrationAction: (number: string) => ReactNode;
}) {
  const en = language === "en";
  const id = useId();
  const [search, setSearch] = useState("");
  const [product, setProduct] = useState("all");
  const [payment, setPayment] = useState("all");
  const [sort, setSort] = useState<{ column: SortColumn; direction: "ascending" | "descending" }>({ column: "name", direction: "ascending" });
  const term = search.trim().toLocaleLowerCase();
  const products = [...new Set(registrations.map(item => item.product_name))].sort((a, b) => (a ?? "").localeCompare(b ?? "", language));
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
        case "payment": return item.payment_status ? paymentLabels[item.payment_status][language] : null;
        case "tags": return item.tags.map(tag => tag.name).sort((x, y) => x.localeCompare(y, language)).join(", ") || null;
      }
    }
    const left = value(a), right = value(b);
    if (left === null && right !== null) return 1;
    if (right === null && left !== null) return -1;
    const comparison = (left ?? "").localeCompare(right ?? "", language, { numeric: true });
    return comparison * (sort.direction === "ascending" ? 1 : -1)
      || a.registration_number.localeCompare(b.registration_number, language, { numeric: true });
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

  return <section className="athlete-directory" aria-label={en ? "Athlete registrations" : "Inscrições dos atletas"}>
    <div className="athlete-table-filters">
      <label className="athlete-table-search">
        {en ? "Search by name, tag or registration number" : "Buscar por nome, tag ou número da inscrição"}
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <div className="athlete-table-field"><label htmlFor={`${id}-type`}>{en ? "Registration type" : "Tipo de inscrição"}</label>
        <select id={`${id}-type`} value={product} onChange={event => setProduct(event.target.value)}>
          <option value="all">{en ? "All registration types" : "Todos os tipos"}</option>
          {products.map(name => <option key={JSON.stringify(name)} value={JSON.stringify(name)}>{name ?? (en ? "Unavailable" : "Indisponível")}</option>)}
        </select>
      </div>
      <div className="athlete-table-field"><label htmlFor={`${id}-payment`}>{en ? "Payment status" : "Situação do pagamento"}</label>
        <select id={`${id}-payment`} value={payment} onChange={event => setPayment(event.target.value)}>
          <option value="all">{en ? "All payment statuses" : "Todas as situações"}</option>
          {Object.entries(paymentLabels).map(([value, label]) => <option key={value} value={value}>{label[language]}</option>)}
          {registrations.some(item => !item.payment_status) && <option value="unavailable">{en ? "Payment unavailable" : "Pagamento indisponível"}</option>}
        </select>
      </div>
      <button type="button" className="athlete-clear-filters" disabled={!filtered} onClick={clearFilters}>{en ? "Clear filters" : "Limpar filtros"}</button>
    </div>
    <div className="athlete-table-toolbar">
      <p role="status">{en ? `Showing ${matches.length} of ${registrations.length} registrations` : `Exibindo ${matches.length} de ${registrations.length} inscrições`}</p>

    </div>
    {matches.length === 0 ? <div className="operational-empty">
      <p>{registrations.length === 0 ? (en ? "No registrations yet." : "Nenhuma inscrição encontrada.") : (en ? "No athletes match your search." : "Nenhum atleta encontrado para esta busca.")}</p>
      {filtered && <button type="button" onClick={clearFilters}>{en ? "Show all registrations" : "Exibir todas as inscrições"}</button>}
    </div> : <>
      <div className="review-table-scroll" role="region" aria-label={en ? "Athlete table" : "Tabela de atletas"} aria-describedby="athlete-table-scroll-hint" tabIndex={0}>
        <table className="review-table athlete-table">
          <thead><tr>
            {header("name", en ? "Athlete" : "Atleta")}
            {header("number", en ? "Registration" : "Inscrição")}
            {header("product", en ? "Registration type" : "Tipo de inscrição")}
            {header("payment", en ? "Payment" : "Pagamento")}
            {header("tags", "Tags")}
            <th scope="col">{en ? "Action" : "Ação"}</th>
          </tr></thead>
          <tbody>{matches.map(item => <tr key={item.registration_number}>
            <th scope="row">{item.social_name || item.full_name}</th>
            <td><strong>{item.registration_number}</strong>
              <div className="review-table-status"><RegistrationStatus status={item.registration_status} language={language} /></div>
              {item.parental_consent_required && <p className="registration-notice" role="status">{en ? "Signed parental consent form missing. Verify before participation." : "Termo de responsabilidade assinado pendente. Verifique antes da participação."}</p>}
            </td>
            <td>{item.product_name ?? (en ? "Unavailable" : "Indisponível")}</td>
            <td><span className={`athlete-payment athlete-payment-${item.payment_status ?? "unavailable"}`}>{item.payment_status ? paymentLabels[item.payment_status][language] : (en ? "Payment unavailable" : "Pagamento indisponível")}</span></td>
            <td><TagPills tags={item.tags} language={language} /></td>
            <td>{renderRegistrationAction(item.registration_number)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="athlete-table-scroll-hint muted" id="athlete-table-scroll-hint">{en ? "Scroll horizontally to see all columns and actions." : "Role na horizontal para ver todas as colunas e ações."}</p>
    </>}
  </section>;
}
