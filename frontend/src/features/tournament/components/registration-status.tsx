import { i18n, type TranslationKey, type AppLanguage } from "@/lib/i18n";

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

export function RegistrationStatus({ status, language }: { status: string; language: AppLanguage }) {
  return (
    <span className={`registration-status registration-status-${status}`}>
      {i18n.t(statusLabel(status), { lng: language, ns: "common" })}
    </span>
  );
}
