import { useTranslation } from "react-i18next";

export function RegistrationProgress({ current }: { current: 1 | 2 | 3 }) {
  const { t } = useTranslation("registration");
  const steps = [t("progressRegistration"), t("progressPixAndProof"), t("progressFollowUp")];

  return (
    <ol className="registration-progress" aria-label={t("progressLabel")}>
      {steps.map((step, index) => (
        <li key={step} aria-current={current === index + 1 ? "step" : undefined}>
          <span aria-hidden="true">{index + 1}</span>{step}
        </li>
      ))}
    </ol>
  );
}
