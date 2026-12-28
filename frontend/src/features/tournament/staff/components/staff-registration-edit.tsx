import { useTranslation } from "react-i18next";
import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import { cancelRegistration } from "@/features/tournament/api/registration-refunds";
import { RegistrationDetailsForm } from "@/features/tournament/components/registration-details-form";
import { StaffRegistrationTags } from "@/features/tournament/staff/components/staff-registration-tags";
import { captureSessionScope } from "@/lib/session-scope";
import type { OwnerRegistration, Tournament } from "@/features/tournament/api/schemas";

export function StaffRegistrationEdit({ registration, tournament, user, onSaved }: {
  registration: OwnerRegistration; tournament: Tournament; user: User; onSaved: () => void;
}) {
  const { t } = useTranslation("registration");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelPending, setCancelPending] = useState(false);
  const [cancelError, setCancelError] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  async function cancel() {
    if (cancelPending) return;
    setCancelPending(true); setCancelError(false);
    const scope = captureSessionScope();
    try {
      await cancelRegistration(user.id, tournament.id, registration.registration_number);
      if (!scope.isCurrent()) return;
      setCancelled(true); setConfirmCancel(false); onSaved();
    } catch {
      if (scope.isCurrent()) { setCancelError(true); onSaved(); }
    } finally { setCancelPending(false); }
  }
  return <div className="registration-edit">
    <details className="staff-record-panel record-edit-details">
      <summary>{t("editAthleteDetails")}</summary>
      <p className="muted">{t("correctionsKeepOwner")}</p>
      <RegistrationDetailsForm registration={registration} tournamentId={tournament.id} userId={user.id} onSaved={onSaved} />
    </details>
    <StaffRegistrationTags userId={user.id} tournamentId={tournament.id} number={registration.registration_number} />
    <section className="registration-card"><h2>{t("participationManagement")}</h2>
      {cancelled || registration.registration_status === "cancelled" ? <p role="status">{t("registrationCancelled")}</p> : confirmCancel ? <>
        <p>{t("cancellationReleasesSeat")}</p>
        <p>{tournament.refunds_allowed ? t("verifiedPaymentCreatesRefund") : t("tournamentDoesNotAllowRefunds")}</p>
        {cancelError && <p role="alert">{t("couldNotCancelRegistration")}</p>}
        <button type="button" className="registration-danger" disabled={cancelPending} onClick={() => void cancel()}>{t("confirmCancellation")}</button>{" "}<button type="button" disabled={cancelPending} onClick={() => { setConfirmCancel(false); setCancelError(false); }}>{t("keepRegistration")}</button>
      </> : <button type="button" className="registration-danger" onClick={() => setConfirmCancel(true)}>{t("cancelParticipation")}</button>}
    </section>
  </div>;
}
