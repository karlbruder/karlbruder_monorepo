import { useTranslation } from "react-i18next";
import { type TranslationKey } from "@/lib/i18n";
import "@/features/tournament/components/registration-status.css";

function statusLabel(status: string): TranslationKey {
  switch (status) {
    case "awaiting_payment": return "awaitingPayment";
    case "awaiting_payment_confirmation": return "awaitingPaymentConfirmation";
    case "confirmed": return "confirmedRegistration";
    case "waitlist": return "waitlist";
    case "cancelled": return "cancelled";
    default: return "statusUnavailable";
  }
}

export function RegistrationStatus({ status }: { status: string }) {
  const { t } = useTranslation("common");
  return (
    <span className={`registration-status registration-status-${status}`}>
      {t(statusLabel(status))}
    </span>
  );
}
