import { RegistrationNotice } from "@/features/tournament/components/registration-notice";
import { StaffActionButton } from "@/features/tournament/staff/components/staff-action-button";
import { ReviewTableRegion } from "@/features/tournament/staff/components/review-table-region";
import { PageHeader } from "@/components/page-header";
import { Fragment, useId } from "react";
import { disciplineLabelKeys } from "@/features/tournament/staff/utils/discipline-labels";
import { useTranslation } from "react-i18next";
import { captureSessionScope } from "@/lib/session-scope";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { confirmWaitlist, getWaitlist, WaitlistError } from "@/features/tournament/staff/api/waitlist";
import { cancelRegistration, getRegistrationRefund } from "@/features/tournament/api/registration-refunds";
import { TagPills } from "@/features/tournament/components/tag-pills";
import "@/features/tournament/components/tournament-registration.css";
import "@/features/tournament/staff/components/waitlist.css";
import { routes } from "@/routes";

type Props = { userId: string; tournamentId: string };
type Action = { number: string; name: string; type: "confirm" | "cancel" };

export function Waitlist({ userId, tournamentId }: Props) {
  const titleId = useId();
  const { t: tStaff } = useTranslation("staffTournament");
  const { t } = useTranslation("registration");
  const { t: tCommon } = useTranslation("common");
  const query = useQuery({ queryKey: ["waitlist", userId, tournamentId], queryFn: ({ signal }) => getWaitlist(userId, tournamentId, signal), refetchOnMount: "always" });
  const [action, setAction] = useState<Action | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ message: string; refund?: boolean } | null>(null);
  const full = query.data?.disciplines.every(({ capacity, occupied }) => capacity !== null && occupied >= capacity);

  async function submit() {
    if (!action || pending) return;
    const scope = captureSessionScope();
    setPending(true); setError(""); setResult(null);
    try {
      if (action.type === "confirm") {
        await confirmWaitlist(userId, tournamentId, action.number);
        if (!scope.isCurrent()) return;
        setResult({ message: t("waitlistConfirmed", { name: action.name }) });
      } else {
        await cancelRegistration(userId, Number(tournamentId), action.number);
        try {
          const refund = await getRegistrationRefund(userId, Number(tournamentId), action.number);
          if (!scope.isCurrent()) return;
          setResult(refund.refund_status === "awaiting_refund"
            ? { message: t("waitlistCancelledRefund", { name: action.name }), refund: true }
            : { message: t("waitlistCancelledNoRefund", { name: action.name }) });
        } catch {
          if (!scope.isCurrent()) return;
        setResult({ message: t("waitlistCancelledRefundUnknown", { name: action.name }), refund: true });
        }
      }
      setAction(null);
      await query.refetch();
    } catch (caught) {
      if (!scope.isCurrent()) return;
      setError(action.type === "confirm" && caught instanceof WaitlistError && caught.detail === "Parental consent form required"
        ? t("parentalConsentRequiredBeforeConfirmation")
        : action.type === "confirm" && caught instanceof WaitlistError && caught.status === 409
          ? t("noSeatOrNoLongerWaitlisted")
          : t("couldNotSaveWaitlistChange"));
    } finally { setPending(false); }
  }

  return <section aria-labelledby={titleId}>
    <PageHeader eyebrow={tCommon("tournament")} title={t("participantsOnWaitlist")} id={titleId}>
      <p>{t("paymentsApprovedStaffDecision")}</p>
    </PageHeader>
    {query.isPending && <p role="status">{t("loadingWaitlist")}</p>}
    {query.isError && !query.data && <p role="alert">{t("couldNotLoadWaitlist")} <StaffActionButton onClick={() => void query.refetch()}>{tCommon("retry")}</StaffActionButton></p>}
    {query.data && <>
      <div className="waitlist-facts">
        {query.data.disciplines.map(({ id, discipline, occupied, capacity }, _, all) => <Fragment key={id}>
          <div><strong>{occupied}{capacity !== null && ` / ${capacity}`}</strong><span>{all.length > 1 && tStaff(disciplineLabelKeys[discipline]) + " · "}{t("occupiedSeats")}</span></div>
          <div><strong>{capacity === null ? t("unlimited") : Math.max(0, capacity - occupied)}</strong><span>{t("availableSeats")}</span></div>
        </Fragment>)}
        <div><strong>{query.data.registrations.length}</strong><span>{t("participantsWaiting")}</span></div>
      </div>
      <RegistrationNotice as="div"><strong>{t("noAutomaticPromotion")}</strong><p>{t("freeSeatDoesNotChangeRegistration")}</p></RegistrationNotice>
      <StaffActionButton type="button" onClick={() => void query.refetch()} disabled={query.isFetching}>{tCommon("refresh")}</StaffActionButton>
      {result && <RegistrationNotice role="status" variant="success">{result.message} {result.refund && <Link to={routes.staffRefunds}>{t("openRefundQueue")}</Link>}</RegistrationNotice>}
      {query.isError && <p role="alert">{t("couldNotRefreshWaitlist")}</p>}
      {query.data.registrations.length === 0 ? <div className="operational-empty"><p>{t("noPaidRegistrationsWaiting")}</p></div> : <ReviewTableRegion labelledBy={titleId}>
        <table className="review-table waitlist-table"><thead><tr><th scope="col">{t("participant")}</th><th scope="col">{tCommon("registration")}</th><th scope="col">Tags</th><th scope="col">{tCommon("payment")}</th><th scope="col">{t("actions")}</th></tr></thead><tbody>
          {query.data.registrations.map(item => <tr key={item.registration_number}><th scope="row">{item.social_name || item.full_name}</th><td>{item.registration_number}{item.parental_consent_required && <p>{t("parentalConsentFormRequired")}</p>}</td><td><TagPills tags={item.tags} /></td><td>{t("approved")}</td><td><div className="waitlist-actions"><StaffActionButton type="button" disabled={(full && item.consumes_capacity !== false) || pending} onClick={() => { setError(""); setAction({ number: item.registration_number, name: item.social_name || item.full_name, type: "confirm" }); }}>{t("confirmParticipation")}</StaffActionButton><StaffActionButton type="button" disabled={pending} onClick={() => { setError(""); setAction({ number: item.registration_number, name: item.social_name || item.full_name, type: "cancel" }); }}>{t("cancelRegistration")}</StaffActionButton></div></td></tr>)}
        </tbody></table></ReviewTableRegion>}
      <p className="muted">{t("waitlistOrderNotice")}</p>
      {action && <div className="review-card" aria-labelledby="waitlist-action-title"><h2 id="waitlist-action-title">{action.type === "confirm" ? t("confirmParticipationQuestion") : t("cancelRegistrationQuestion")}</h2><p>{action.name} · {action.number}</p><p>{action.type === "confirm" ? t("confirmParticipationNotice") : t("cancelWaitlistNotice")}</p>{error && <p role="alert">{error}</p>}<StaffActionButton type="button" disabled={pending} onClick={() => void submit()}>{action.type === "confirm" ? t("confirmParticipation") : t("confirmCancellationWaitlist")}</StaffActionButton>{" "}<StaffActionButton type="button" disabled={pending} onClick={() => { setAction(null); setError(""); }}>{t("goBack")}</StaffActionButton>{error && <> {" "}<StaffActionButton type="button" onClick={() => void query.refetch()}>{tCommon("refresh")}</StaffActionButton></>}</div>}
    </>}
  </section>;
}
