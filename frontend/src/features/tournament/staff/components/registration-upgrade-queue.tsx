import { StaffActionButton } from "@/features/tournament/staff/components/staff-action-button";
import { ReviewTableRegion } from "@/features/tournament/staff/components/review-table-region";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { listPendingUpgradeRequests } from "@/features/tournament/staff/api/registration-upgrades";
import { formatRegistrationMoney } from "@/features/tournament/staff/utils/format-registration-money";
import { cents } from "@/features/tournament/staff/utils/registration-payment-amounts";
import { routes } from "@/routes";

export function RegistrationUpgradeQueue({ userId }: { userId: string }) {
  const { t } = useTranslation("registration");
  const { t: tCommon } = useTranslation("common");
  const { locale } = useLanguage();
  const [offset, setOffset] = useState(0);
  const query = useQuery({ queryKey: ["registration-upgrade-queue", userId, offset], queryFn: ({ signal }) => listPendingUpgradeRequests(userId, offset, signal) });
  return <>
    <p>{t("allTournamentsStaffAccess")}</p>
    <p>{t("verifyProofsBeforePaidRequest")}</p>
    <div className="review-actions"><StaffActionButton type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("refreshQueue")}</StaffActionButton></div>
    {query.isPending ? <p role="status">{t("loadingRequests")}</p> : query.isError ? <p role="alert">{t("couldNotLoadRequests")}</p> : <>
      <p>{t("pendingRequests")}: {query.data.total}</p>
      {query.data.items.length === 0 ? <div className="operational-empty"><p>{t("noPendingRequests")}</p></div> : <ReviewTableRegion label={t("pendingRequests")}>
        <table className="review-table"><thead><tr>
          <th scope="col">{tCommon("athlete")}</th><th scope="col">{tCommon("registration")}</th><th scope="col">{t("requestedTier")}</th><th scope="col">{tCommon("action")}</th>
        </tr></thead><tbody>{query.data.items.map(item => <tr key={item.id}>
          <th scope="row">{item.full_name}</th><td><strong>{item.registration_number}</strong><small>{item.tournament_name}</small></td>
          <td><strong>{item.product_name}</strong><small>{formatRegistrationMoney(cents(item.quoted_amount), locale)}</small></td>
          <td><Link to={routes.staffTournamentAthleteHref(item.tournament_id, item.registration_number)}>{t("reviewRequest")}</Link></td>
        </tr>)}</tbody></table>
      </ReviewTableRegion>}
      {(offset > 0 || offset + query.data.limit < query.data.total) && <nav className="review-actions" aria-label={t("requestPages")}>
        <StaffActionButton type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - query.data.limit))}>{tCommon("previous")}</StaffActionButton>
        <StaffActionButton type="button" disabled={offset + query.data.limit >= query.data.total} onClick={() => setOffset(offset + query.data.limit)}>{tCommon("next")}</StaffActionButton>
      </nav>}
    </>}
  </>;
}
