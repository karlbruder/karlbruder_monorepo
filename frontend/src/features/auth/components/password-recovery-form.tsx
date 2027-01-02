import { StatusNotice } from "@/components/status-notice";
import { TextField } from "@/components/text-field";
import { PrimaryButton } from "@/components/primary-button";
import { useTranslation } from "react-i18next";
import { useAuthFormError } from "@/features/auth/hooks/use-auth-form-error";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { routes } from "@/routes";

import { getPasswordRecoveryRedirectUrl } from "@/features/auth/utils/account-navigation";
import { resetPasswordForEmail } from "@/features/auth/api/auth";
import { isSupabaseAuthServiceUnavailable, supabaseAuthErrorCopyKey, supabaseAuthErrorField } from "@/features/auth/utils/supabase-auth-errors";
import { AuthStatusNotice } from "@/features/auth/components/auth-status-notice";

type Props = {
  returnTo: string;
};

export default function PasswordRecoveryForm({ returnTo }: Props) {
  const { t } = useTranslation("common");
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const { formError, errorField, setFormError, formRef, errorRef } = useAuthFormError();
  const [serviceUnavailable, setServiceUnavailable] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setFormError(null);
    setServiceUnavailable(false);
    try {
      const { error } = await resetPasswordForEmail(email, {
        redirectTo: getPasswordRecoveryRedirectUrl(returnTo),
      });
      if (error) {
        if (isSupabaseAuthServiceUnavailable(error)) {
          setServiceUnavailable(true);
        } else {
          setFormError(t(supabaseAuthErrorCopyKey(error, "recover")), supabaseAuthErrorField(error, "recover"));
        }
        return;
      }
      setSent(true);
    } catch {
      setServiceUnavailable(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      {serviceUnavailable && <AuthStatusNotice kind="unavailable" />}
      {sent ? (
        <StatusNotice variant="success">
          <strong>{t("sentVerificationInstructions")}</strong>
          <p className="account-auth-muted">{t("emailActivationInstructions")}</p>
        </StatusNotice>
      ) : (
        <form ref={formRef} onSubmit={submit} aria-describedby={formError && !errorField ? "password-recovery-form-error" : undefined}>
          <TextField label={t("email")}
              id="recover-email"
              name="email"
              aria-invalid={errorField === "email" || undefined}
              aria-describedby={errorField === "email" ? "password-recovery-form-error" : undefined}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
          />
          <PrimaryButton type="submit" disabled={pending}>
            {t("sendRecoveryLink")}
          </PrimaryButton>
        </form>
      )}
      <hr className="account-auth-divider" />
      <p className="account-auth-switch">
        {t("alreadyHaveAccount")}{" "}
        <Link to={`${routes.signIn}?returnTo=${encodeURIComponent(returnTo)}`}>{t("signIn")}</Link>
      </p>
      {formError && <p id="password-recovery-form-error" ref={errorRef} tabIndex={-1} className="account-auth-error" role="alert">{formError}</p>}
    </>
  );
}
