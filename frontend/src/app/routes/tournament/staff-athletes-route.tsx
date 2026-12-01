import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import type { RegistrationSummary, SummaryMetric } from "@/features/tournament/api/tournaments";
import { getOwnRegistration, getTournament, getRegistrationSummary, listStaffRegistrations } from "@/features/tournament/api/tournaments";
import { RegistrationStatus } from "@/features/tournament/components/registration-status";
import { RegistrationEdit } from "@/features/tournament/components/registration-edit";
import "@/features/tournament/components/tournament-registration.css";
import { TagPills } from "@/features/tournament/components/tournament-tags";
import { useLanguage } from "@/hooks/use-language";

export function StaffAthletesRoute() {
  const { tournamentId = "", registrationNumber } = useParams();
  const { session } = useAuthSession();
  const { language } = useLanguage();
  const [search, setSearch] = useState("");
  const navigate = useNavigate();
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
  const matches = query.data?.filter(item => `${item.full_name} ${item.social_name ?? ""} ${item.registration_number}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  if (registrationNumber) return <section>
    {(details.isPending || tournament.isPending) && <p role="status">{en ? "Loading registration..." : "Carregando inscrição..."}</p>}
    {(details.isError || tournament.isError) && <p role="alert">{en ? "Could not load registration." : "Não foi possível carregar a inscrição."} <button type="button" onClick={() => { void details.refetch(); void tournament.refetch(); }}>{en ? "Try again" : "Tentar novamente"}</button></p>}
    {(details.isError || tournament.isError) && <button type="button" onClick={() => navigate(`/staff/tournaments/${tournamentId}/athletes`)}>{en ? "Back" : "Voltar"}</button>}
    {details.data && tournament.data && <RegistrationEdit staff registration={details.data} tournament={tournament.data} user={session!.user} language={language} onBack={() => navigate(`/staff/tournaments/${tournamentId}/athletes`)} onSaved={() => { void details.refetch(); void query.refetch(); }} />}
  </section>;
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
          <div className="review-search">
            <label>
              {en ? "Search by name or registration number" : "Buscar por nome ou número da inscrição"}
              <input value={search} onChange={event => setSearch(event.target.value)} />
            </label>
          </div>
          {matches?.length === 0 ? (
            <div className="operational-empty">
              <p>{query.data.length === 0 ? (en ? "No registrations yet." : "Nenhuma inscrição encontrada.") : (en ? "No athletes match your search." : "Nenhum atleta encontrado para esta busca.")}</p>
            </div>
          ) : (
            <div className="review-table-scroll" role="region" aria-labelledby="tournament-athletes-title" tabIndex={0}>
              <table className="review-table">
                <thead>
                  <tr>
                    <th scope="col">{en ? "Athlete" : "Atleta"}</th>
                    <th scope="col">{en ? "Registration" : "Inscrição"}</th>
                    <th scope="col">{en ? "Registration type" : "Tipo de inscrição"}</th>
                    <th scope="col">Tags</th>
                    <th scope="col">{en ? "Action" : "Ação"}</th>
                  </tr>
                </thead>
                <tbody>
                  {matches?.map(item => (
                    <tr key={item.registration_number}>
                      <th scope="row">{item.social_name || item.full_name}</th>
                      <td>
                        <strong>{item.registration_number}</strong>
                        <div className="review-table-status"><RegistrationStatus status={item.registration_status} language={language} /></div>
                        {item.parental_consent_required && <p className="registration-notice" role="status">{en ? "Signed parental consent form missing. Verify before participation." : "Termo de responsabilidade assinado pendente. Verifique antes da participação."}</p>}
                      </td>
                      <td>{item.product_name ?? (en ? "Unavailable" : "Indisponível")}</td>
                      <td><TagPills tags={item.tags} language={language} /></td>
                      <td><Link className="secondary-button" to={`/staff/tournaments/${encodeURIComponent(tournamentId)}/athletes/${encodeURIComponent(item.registration_number)}`}>{en ? "Manage registration" : "Gerenciar inscrição"}</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}


function RegistrationSummaryPanel({ summary, en }: { summary: RegistrationSummary; en: boolean }) {
  const money = (metric: SummaryMetric) => `${new Intl.NumberFormat(en ? "en-US" : "pt-BR", { style: "currency", currency: "BRL" }).format(Number(metric.amount))}${metric.complete ? "" : (en ? ` (incomplete: ${metric.missing_registration_count})` : ` (incompleto: ${metric.missing_registration_count})`)}`;
  const rows = summary.products;
  const exempt = rows.filter(row => !row.consumes_capacity);
  const cells = (counts: RegistrationSummary["counts"], amounts: RegistrationSummary["money"]) => <><td>{counts.total}</td><td>{counts.confirmed}</td><td>{counts.cancelled}</td><td>{money(amounts.registration_prices)}</td><td>{money(amounts.received)}</td></>;
  return <section className="review-card" aria-labelledby="registration-summary-title">
    <h2 id="registration-summary-title">{en ? "Tournament summary" : "Resumo do torneio"}</h2>
    <p><strong>{en ? "Total registrations" : "Inscrições totais"}: {summary.counts.total}</strong> · {en ? "Confirmed" : "Confirmadas"}: {summary.counts.confirmed}</p>
    <p><strong>{en ? "Competitor seats" : "Vagas de competidores"}: {summary.counts.occupied_seats} / {summary.capacity ?? (en ? "Unlimited" : "Ilimitada")}</strong> · {en ? "Available" : "Disponíveis"}: {summary.remaining_seats ?? (en ? "Unlimited" : "Sem limite")}</p>
    <h3>{en ? "Registrations by product" : "Inscrições por produto"}</h3>
    <div className="review-table-scroll" role="region" aria-label={en ? "Product summary" : "Resumo por produto"} tabIndex={0}><table className="review-table registration-summary-table"><thead><tr><th>{en ? "Product" : "Produto"}</th><th>Total</th><th>{en ? "Confirmed" : "Confirmadas"}</th><th>{en ? "Cancelled" : "Canceladas"}</th><th>{en ? "Registration prices" : "Valor das inscrições"}</th><th>{en ? "Received" : "Recebido"}</th></tr></thead><tbody>
      {rows.map(row => <tr key={row.tournament_product_id ?? "unavailable"}><th scope="row">{row.name ?? (en ? "Unavailable" : "Indisponível")}{!row.consumes_capacity && "*"}</th>{cells(row.counts, row.money)}</tr>)}
    </tbody><tfoot><tr><th scope="row">Total</th>{cells(summary.counts, summary.money)}</tr></tfoot></table></div>
    {exempt.length > 0 && <p className="muted">{exempt.length === 1 ? `* ${exempt[0].name ?? (en ? "This product" : "Este produto")} ${en ? "does not occupy a tournament slot." : "não ocupa vaga no torneio."}` : (en ? "* These products do not occupy tournament slots." : "* Estes produtos não ocupam vagas no torneio.")}</p>}
  </section>;
}
