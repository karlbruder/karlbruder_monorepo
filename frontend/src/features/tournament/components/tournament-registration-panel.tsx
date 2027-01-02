import { RegistrationNotice } from "@/features/tournament/components/registration-notice";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { ownTournamentRegistrationsQueryKey } from "@/features/tournament/hooks/use-own-tournament-registrations";
import {
  ownerRegistrationQueryKey,
  useOwnerRegistration,
} from "@/features/tournament/hooks/use-owner-registration";
import TournamentPaymentPanel from "@/features/tournament/components/tournament-payment-panel";
import { RegistrationStatus } from "@/features/tournament/components/registration-status";
import { RegistrationProgress } from "@/features/tournament/components/registration-progress";
import { RegistrationRefundStatus } from "@/features/tournament/components/registration-refund-status";
import { RegistrationUpgrades } from "@/features/tournament/components/registration-upgrades";
import { RegistrationEdit } from "@/features/tournament/components/registration-edit";
import { RegistrationParentalConsent } from "@/features/tournament/components/registration-parental-consent";
import { RegistrationCancellation } from "@/features/tournament/components/registration-cancellation";
import type { OwnerRegistration, Tournament } from "@/features/tournament/api/schemas";

function isTransientRefreshError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (!(error instanceof Error)) return false;
  const match = /^http-(\d{3})$/.exec(error.message);
  if (!match) return false;
  const status = Number(match[1]);
  return status === 408 || status === 429 || status >= 500;
}

export default function TournamentRegistrationPanel({ tournament, user, registrationNumber, onCancelled }: {
  tournament: Tournament; user: User; registrationNumber: string;
  onCancelled?: () => void;
}) {
  const { t } = useTranslation("common");
  const client = useQueryClient();
  const registrationQueryKey = ownerRegistrationQueryKey(tournament.id, registrationNumber, user.id);
  const query = useOwnerRegistration(tournament.id, registrationNumber, user.id);
  const [confirmCancellation, setConfirmCancellation] = useState(false);
  const [editing, setEditing] = useState(false);
  const confirmingCancellation = tournament.refunds_allowed === true && confirmCancellation;
  const registration = query.data;

  function updateSubmittedStatus(submitted: OwnerRegistration) {
    if (submitted.tournament_id !== tournament.id || submitted.registration_number !== registrationNumber ||
        (submitted.user_id && submitted.user_id !== user.id) || submitted.registration_status !== "awaiting_payment_confirmation") return;
    const state = client.getQueryState(registrationQueryKey);
    if (state?.status === "error" && !isTransientRefreshError(state.error)) return;
    client.setQueryData<typeof registration>(registrationQueryKey, current =>
      current?.registration_status === "awaiting_payment"
        ? { ...current, registration_status: submitted.registration_status }
        : current,
    );
  }

  if (query.isPending) return <p role="status">{t("loadingTournamentDetails")}</p>;
  const transientRefreshError = query.isError && Boolean(registration) && isTransientRefreshError(query.error);
  if ((query.isError && !transientRefreshError) || !registration || (registration.user_id && registration.user_id !== user.id)) return <section className="registration-card"><p role="alert">{t(query.error instanceof Error && query.error.message === "http-404" || registration?.user_id && registration.user_id !== user.id ? "registrationUnavailableForAccount" : "couldNotLoadRegistration")}</p><button onClick={() => void query.refetch()}>{t("retry")}</button></section>;
  const cancelled = registration.registration_status === "cancelled";
  if (editing && !cancelled) return <RegistrationEdit registration={registration} tournament={tournament} user={user} onBack={() => setEditing(false)} onSaved={() => { void query.refetch(); }} />;
  return <>
    {!cancelled && <RegistrationProgress current={registration.registration_status === "awaiting_payment" ? 2 : 3} />}
    <section className="registration-card registration-overview-card" aria-label={t("yourRegistration")}>
      <div className="registration-overview-heading"><h2>{t("yourRegistration")}</h2><strong>{registration.registration_number}</strong></div>
      {transientRefreshError && <p role="alert">{t("couldNotRefreshRegistrationTry")} <button type="button" onClick={() => void query.refetch()}>{t("retry")}</button></p>}
      <dl className="registration-status-facts">
        {registration.product_name && <div><dt>{t("registrationType")}</dt><dd>{registration.product_name}</dd></div>}
        <div><dt>{t("status")}</dt><dd><RegistrationStatus status={registration.registration_status} /></dd></div>
      </dl>
      {registration.product_description && <p>{registration.product_description}</p>}
      {!cancelled && <button type="button" className="registration-edit-action" onClick={() => setEditing(true)}><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg>{t("editRegistrationDetails")}</button>}
      <RegistrationParentalConsent
        tournamentId={tournament.id}
        registrationNumber={registrationNumber}
        userId={user.id}
        required={Boolean(registration.parental_consent_required)}
        available={Boolean(registration.parental_consent_form_available)}
        cancelled={cancelled || confirmingCancellation}
        onUploaded={() => Promise.all([query.refetch(), client.invalidateQueries({ queryKey: ownTournamentRegistrationsQueryKey(tournament.id) })])}
      />
      {registration.registration_status === "confirmed" && !registration.parental_consent_required && <RegistrationNotice variant="success" role="status">{t("yourParticipationIsConfirmed")}</RegistrationNotice>}
    </section>
    {cancelled ? <RegistrationRefundStatus userId={user.id} tournamentId={tournament.id} number={registrationNumber} /> : <>
      {!confirmingCancellation && <TournamentPaymentPanel tournament={tournament} user={user} registrationNumber={registrationNumber} registrationStatus={registration.registration_status} onProofSubmitted={updateSubmittedStatus} onRegistrationRefresh={() => query.refetch()} />}
    {!confirmingCancellation && <RegistrationUpgrades registration={registration} userId={user.id} onChanged={() => { void query.refetch(); }} />}
      {tournament.refunds_allowed === true && (
        <RegistrationCancellation
          tournamentId={tournament.id}
          registrationNumber={registrationNumber}
          userId={user.id}
          registrationStatus={registration.registration_status}
          confirming={confirmingCancellation}
          pendingUpload={false}
          onConfirmingChange={setConfirmCancellation}
          onCancelled={onCancelled}
          onRefresh={() => query.refetch()}
        />
      )}
    </>}
  </>;
}
