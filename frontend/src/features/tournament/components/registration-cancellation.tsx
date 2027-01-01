import { RegistrationNotice } from "@/features/tournament/components/registration-notice";
import { useTranslation } from "react-i18next";
import { useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cancelRegistration } from "@/features/tournament/api/registration-refunds";
import { ownTournamentRegistrationsQueryKey } from "@/features/tournament/hooks/use-own-tournament-registrations";
import { ownerRegistrationQueryKey } from "@/features/tournament/hooks/use-owner-registration";
import { captureSessionScope } from "@/lib/session-scope";

export function RegistrationCancellation({
  tournamentId,
  registrationNumber,
  userId,
  registrationStatus,
  confirming,
  pendingUpload,
  onConfirmingChange,
  onCancelled,
  onRefresh,
}: {
  tournamentId: number;
  registrationNumber: string;
  userId: string;
  registrationStatus: string;
  confirming: boolean;
  pendingUpload: boolean;
  onConfirmingChange: (confirming: boolean) => void;
  onCancelled?: () => void;
  onRefresh: () => Promise<{ data?: { registration_status?: string } }>;
}) {
  const { t } = useTranslation("common");
  const client = useQueryClient();
  const cancellationHeading = useRef<HTMLHeadingElement>(null);
  const registrationQueryKey = ownerRegistrationQueryKey(tournamentId, registrationNumber, userId);

  useEffect(() => {
    if (confirming) cancellationHeading.current?.focus();
  }, [confirming]);

  const cancellation = useMutation({
    onMutate: () => captureSessionScope(),
    mutationFn: () => cancelRegistration(userId, tournamentId, registrationNumber),
    onSuccess: async (_result, _variables, scope) => {
      if (!scope.isCurrent()) return;
      onCancelled?.();
      await client.cancelQueries({ queryKey: registrationQueryKey });
      if (!scope?.isCurrent()) return;
      client.setQueryData(registrationQueryKey, (current: { registration_status: string } | undefined) =>
        current ? { ...current, registration_status: "cancelled" } : current,
      );
      await client.invalidateQueries({ queryKey: ownTournamentRegistrationsQueryKey(tournamentId) });
    },
    onError: async (_error, _variables, scope) => {
      if (!scope?.isCurrent()) return;
      const refreshed = await onRefresh();
      if (!scope?.isCurrent()) return;
      if (refreshed.data?.registration_status === "cancelled") {
        onCancelled?.();
        await client.invalidateQueries({ queryKey: ownTournamentRegistrationsQueryKey(tournamentId) });
      }
    },
  });

  return (
    <section className="registration-card">
      {confirming ? <>
        <h2 ref={cancellationHeading} tabIndex={-1}>{t("cancelParticipation")}</h2>
        <RegistrationNotice>{t("cancellationReleasesSeat")}</RegistrationNotice>
        <p>{t("verifiedPaymentRefundTimeline")}</p>
        {(registrationStatus === "awaiting_payment" || registrationStatus === "awaiting_payment_confirmation") &&
          <p>{t("unverifiedPixCancellationNotice")}</p>}
        {cancellation.isError && <p role="alert">{t("cancellationConfirmationFailed")}</p>}
        <div className="registration-refund-actions">
          <button type="button" className="registration-danger" disabled={cancellation.isPending} onClick={() => cancellation.mutate()}>{t(cancellation.isPending ? "cancelling" : "confirmCancellation")}</button>
          <button type="button" disabled={cancellation.isPending} onClick={() => { cancellation.reset(); onConfirmingChange(false); }}>{t("keepMyRegistration")}</button>
        </div>
      </> : <button type="button" className="registration-danger" disabled={pendingUpload} onClick={() => onConfirmingChange(true)}>{t("cancelParticipation")}</button>}
    </section>
  );
}
