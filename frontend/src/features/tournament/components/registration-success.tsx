import { useTranslation } from "react-i18next";
import type { RegistrationCreated } from "@/features/tournament/api/registrations";
import type { Tournament } from "@/features/tournament/api/tournament-event";
export function RegistrationSuccess({ result, tournament }: { result: RegistrationCreated; tournament: Tournament }) {
  const { t } = useTranslation("common");
  const statusText = result.registration_status === "awaiting_payment" ? t("awaitingPayment") : result.registration_status;
  return (
    <section className="registration-card registration-success" aria-labelledby="registration-success-title" role="status">
      <p className="registration-eyebrow">{t("registrationReceived")}</p>
      <h2 id="registration-success-title">{t("keepRegistrationNumber")}</h2>
      <strong className="registration-number">{result.registration_number}</strong>
      <dl className="registration-success-facts">
        <div><dt>{t("tournament")}</dt><dd>{tournament.name}</dd></div>
        {result.product_name && <div><dt>{t("registrationType")}</dt><dd>{result.product_name}</dd></div>}
        <div><dt>{t("participant")}</dt><dd>{result.full_name}</dd></div>
        <div><dt>{t("email")}</dt><dd>{result.email}</dd></div>
        <div><dt>{t("status")}</dt><dd>{statusText}</dd></div>
      </dl>
      {result.product_description && <p>{result.product_description}</p>}
      {result.registration_status === "awaiting_payment" && (
        <p>{t("registrationNextStep")}</p>
      )}
    </section>
  );
}
