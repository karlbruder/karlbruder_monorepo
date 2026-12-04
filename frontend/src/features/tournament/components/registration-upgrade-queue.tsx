import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { listPendingUpgradeRequests } from "@/features/tournament/api/registration-upgrades";
import { cents, formatRegistrationMoney } from "@/features/tournament/utils/registration-money";
import type { AppLanguage } from "@/utils/app-copy";

export function RegistrationUpgradeQueue({ userId, language }: { userId: string; language: AppLanguage }) {
  const en = language === "en";
  const [offset, setOffset] = useState(0);
  const query = useQuery({ queryKey: ["registration-upgrade-queue", userId, offset], queryFn: ({ signal }) => listPendingUpgradeRequests(userId, offset, signal) });
  return <>
    <p>{en ? "All tournaments · staff access" : "Todos os torneios · acesso administrativo"}</p>
    <p>{en ? "Verify payment proofs before applying a paid request. Requests do not change the current registration." : "Confira os comprovantes antes de aplicar uma solicitação paga. As solicitações não alteram a inscrição atual."}</p>
    <div className="review-actions"><button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>{en ? "Refresh queue" : "Atualizar fila"}</button></div>
    {query.isPending ? <p role="status">{en ? "Loading requests…" : "Carregando solicitações…"}</p> : query.isError ? <p role="alert">{en ? "Could not load requests. Try refreshing the queue." : "Não foi possível carregar as solicitações. Tente atualizar a fila."}</p> : <>
      <p>{en ? "Pending requests" : "Solicitações pendentes"}: {query.data.total}</p>
      {query.data.items.length === 0 ? <div className="operational-empty"><p>{en ? "No pending requests." : "Nenhuma solicitação pendente."}</p></div> : <div className="review-table-scroll" role="region" tabIndex={0} aria-label={en ? "Pending requests" : "Solicitações pendentes"}>
        <table className="review-table"><thead><tr>
          <th scope="col">{en ? "Athlete" : "Atleta"}</th><th scope="col">{en ? "Registration" : "Inscrição"}</th><th scope="col">{en ? "Requested tier" : "Tipo solicitado"}</th><th scope="col">{en ? "Action" : "Ação"}</th>
        </tr></thead><tbody>{query.data.items.map(item => <tr key={item.id}>
          <th scope="row">{item.full_name}</th><td><strong>{item.registration_number}</strong><small>{item.tournament_name}</small></td>
          <td><strong>{item.product_name}</strong><small>{formatRegistrationMoney(cents(item.quoted_amount), language)}</small></td>
          <td><Link to={`/staff/tournaments/${item.tournament_id}/athletes/${encodeURIComponent(item.registration_number)}`}>{en ? "Review request" : "Revisar solicitação"}</Link></td>
        </tr>)}</tbody></table>
      </div>}
      {(offset > 0 || offset + query.data.limit < query.data.total) && <nav className="review-actions" aria-label={en ? "Request pages" : "Páginas de solicitações"}>
        <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - query.data.limit))}>{en ? "Previous" : "Anterior"}</button>
        <button type="button" disabled={offset + query.data.limit >= query.data.total} onClick={() => setOffset(offset + query.data.limit)}>{en ? "Next" : "Próxima"}</button>
      </nav>}
    </>}
  </>;
}
