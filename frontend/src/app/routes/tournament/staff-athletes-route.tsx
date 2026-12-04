import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import type { RegistrationSummary, SummaryMetric } from "@/features/tournament/api/tournaments";
import { getOwnRegistration, getTournament, getRegistrationSummary, listStaffRegistrations } from "@/features/tournament/api/tournaments";
import { StaffAthleteTable } from "@/features/tournament/components/staff-athlete-table";
import { StaffRegistrationUpgrades } from "@/features/tournament/components/staff-registration-upgrades";
import { StaffRegistrationPayments } from "@/features/tournament/components/staff-registration-payments";
import { RegistrationStatus } from "@/features/tournament/components/registration-status";
import { paymentLabels } from "@/features/tournament/utils/athlete-payment-labels";
import { RegistrationEdit } from "@/features/tournament/components/registration-edit";
import "@/features/tournament/components/tournament-registration.css";
import "@/features/tournament/components/staff-registration-detail.css";
import { useLanguage } from "@/hooks/use-language";

export function StaffAthletesRoute() {
  const { tournamentId = "", registrationNumber } = useParams();
  const { session } = useAuthSession();
  const { language } = useLanguage();
  const en = language === "en";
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
      <Link className="record-back" to={`/staff/tournaments/${tournamentId}/athletes`}>← {en ? "Tournament athletes" : "Atletas do torneio"}</Link>
      <header className="record-heading">
        <h1 id="staff-record-title">{en ? "Manage registration" : "Gerenciar inscrição"}</h1>
        {record && <p><strong>{record.full_name}</strong><span>{record.registration_number}</span>{tournament.data?.name && <span>{tournament.data.name}</span>}</p>}
      </header>
      {(details.isPending || tournament.isPending) && <p role="status">{en ? "Loading registration..." : "Carregando inscrição..."}</p>}
      {(details.isError || tournament.isError) && <p role="alert">{en ? "Could not load registration." : "Não foi possível carregar a inscrição."} <button type="button" onClick={() => { void details.refetch(); void tournament.refetch(); }}>{en ? "Try again" : "Tentar novamente"}</button></p>}
      {record && tournament.data && <>
        <section className="staff-record-panel record-overview">
          <h2>{en ? "Registration summary" : "Resumo da inscrição"}</h2>
          <dl className="record-facts">
            <div><dt>{en ? "Registration type" : "Tipo de inscrição"}</dt><dd>{record.product_name ?? (en ? "Unavailable" : "Indisponível")}</dd></div>
            <div><dt>{en ? "Participation" : "Participação"}</dt><dd><RegistrationStatus status={record.registration_status} language={language} /></dd></div>
            <div><dt>{en ? "Payment" : "Pagamento"}</dt><dd>{record.payment_status ? paymentLabels[record.payment_status][language] : (en ? "Unavailable" : "Indisponível")}</dd></div>
          </dl>
          {record.parental_consent_required && record.registration_status !== "cancelled" && <p className="registration-notice" role="status">{en ? "Signed parental consent form missing. Verify before participation." : "Termo de responsabilidade assinado pendente. Verifique antes da participação."}</p>}
          {record.product_description && <details className="record-description"><summary>{en ? "Description" : "Descrição"}</summary><p>{record.product_description}</p></details>}
          <StaffRegistrationUpgrades registration={record} userId={session!.user.id} language={language} onChanged={() => details.refetch({ throwOnError: true })} />
        </section>
        <StaffRegistrationPayments registration={record} userId={session!.user.id} language={language} />
        <RegistrationEdit staff registration={record} tournament={tournament.data} user={session!.user} language={language} onSaved={() => { void details.refetch(); void query.refetch(); }} />
      </>}
    </section>;
  }
  const title = en ? "Tournament athletes" : "Atletas do torneio";
  return (
    <section aria-labelledby="tournament-athletes-title">
      <Link to={`/staff/tournaments/${tournamentId}`}>← {en ? "Tournament" : "Torneio"}</Link>
      <h1 id="tournament-athletes-title">{title}</h1>
      {totals.isPending && <p role="status">{en ? "Loading summary..." : "Carregando resumo..."}</p>}
      {totals.isError && <div role="alert"><p>{totals.data ? (en ? "Summary is outdated. Showing the last result." : "Resumo desatualizado. Exibindo a última consulta.") : (en ? "Summary unavailable." : "Resumo indisponível.")}</p><button type="button" onClick={() => void totals.refetch()}>{en ? "Retry summary" : "Tentar resumo novamente"}</button></div>}
      {totals.data && <RegistrationSummaryPanel summary={totals.data} en={en} />}
      {query.isPending && <p role="status">{en ? "Loading athletes..." : "Carregando atletas..."}</p>}
      {query.isError && <p role="alert">{en ? "Could not load athletes." : "Não foi possível carregar os atletas."} <button type="button" onClick={() => void query.refetch()}>{en ? "Try again" : "Tentar novamente"}</button></p>}
      {query.data && (
        <>
          <p className="muted">{en ? "Find a registration to manage the athlete’s details and tags." : "Encontre uma inscrição para gerenciar os dados e as tags do atleta."}</p>
          <StaffAthleteTable registrations={query.data} language={language} renderRegistrationAction={number => <Link className="secondary-button" to={`/staff/tournaments/${encodeURIComponent(tournamentId)}/athletes/${encodeURIComponent(number)}`}>{en ? "Manage registration" : "Gerenciar inscrição"}</Link>} />
        </>
      )}
    </section>
  );
}


function RegistrationSummaryPanel({ summary, en }: { summary: RegistrationSummary; en: boolean }) {
  const money = (metric: SummaryMetric) => `${new Intl.NumberFormat(en ? "en-US" : "pt-BR", { style: "currency", currency: "BRL" }).format(Number(metric.amount))}${metric.complete ? "" : (en ? ` (incomplete: ${metric.missing_registration_count})` : ` (incompleto: ${metric.missing_registration_count})`)}`;
  const rows = summary.products;
  const exempt = rows.filter(row => !row.consumes_capacity);
  const cells = (counts: RegistrationSummary["counts"], amounts: RegistrationSummary["money"]) => <><td>{counts.total}</td><td>{counts.confirmed}</td><td>{counts.cancelled}</td><td>{money(amounts.registration_prices)}</td><td>{Number(amounts.discounts.amount) === 0 ? money(amounts.discounts) : `−${money(amounts.discounts)}`}</td><td>{money(amounts.after_discounts)}</td><td>{money(amounts.received)}</td></>;
  return <section className="review-card" aria-labelledby="registration-summary-title">
    <h2 id="registration-summary-title">{en ? "Tournament summary" : "Resumo do torneio"}</h2>
    <p><strong>{en ? "Total registrations" : "Inscrições totais"}: {summary.counts.total}</strong> · {en ? "Confirmed" : "Confirmadas"}: {summary.counts.confirmed}</p>
    <p><strong>{en ? "Competitor seats" : "Vagas de competidores"}: {summary.counts.occupied_seats} / {summary.capacity ?? (en ? "Unlimited" : "Ilimitada")}</strong> · {en ? "Available" : "Disponíveis"}: {summary.remaining_seats ?? (en ? "Unlimited" : "Sem limite")}</p>
    <h3>{en ? "Registrations by product" : "Inscrições por produto"}</h3>
    <div className="review-table-scroll" role="region" aria-label={en ? "Product summary" : "Resumo por produto"} aria-describedby="summary-scroll-hint" tabIndex={0}><table className="review-table registration-summary-table"><thead><tr><th>{en ? "Product" : "Produto"}</th><th>Total</th><th>{en ? "Confirmed" : "Confirmadas"}</th><th>{en ? "Cancelled" : "Canceladas"}</th><th>{en ? "Registration prices" : "Valor das inscrições"}</th><th>{en ? "Discounts" : "Descontos"}</th><th>{en ? "After discounts" : "Após descontos"}</th><th>{en ? "Received" : "Recebido"}</th></tr></thead><tbody>
      {rows.map(row => <tr key={row.tournament_product_id ?? "unavailable"}><th scope="row">{row.name ?? (en ? "Unavailable" : "Indisponível")}{!row.consumes_capacity && "*"}</th>{cells(row.counts, row.money)}</tr>)}
    </tbody><tfoot><tr><th scope="row">Total</th>{cells(summary.counts, summary.money)}</tr></tfoot></table></div>
    <p id="summary-scroll-hint" className="registration-summary-scroll-hint muted">{en ? "Scroll horizontally to see all columns." : "Role na horizontal para ver todas as colunas."}</p>
    {exempt.length > 0 && <p className="muted">{exempt.length === 1 ? `* ${exempt[0].name ?? (en ? "This product" : "Este produto")} ${en ? "does not occupy a tournament slot." : "não ocupa vaga no torneio."}` : (en ? "* These products do not occupy tournament slots." : "* Estes produtos não ocupam vagas no torneio.")}</p>}
  </section>;
}
