import { useAuthFormError } from "@/features/auth/hooks/use-auth-form-error";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { accountRoutes } from "@/config/account-routes";
import { getPasswordRecoveryRedirectUrl } from "@/features/auth/utils/account-navigation";
import { resetPasswordForEmail } from "@/features/auth/api/auth";
import { appCopy } from "@/utils/app-copy";
import type { AppCopyKey, AppLanguage } from "@/utils/app-copy";
import { isSupabaseAuthServiceUnavailable, supabaseAuthErrorMessage, supabaseAuthErrorField } from "@/features/auth/utils/supabase-auth-errors";
import { AuthStatusNotice } from "@/features/auth/components/auth-status-notice";

type Props = {
  returnTo: string;
  language: AppLanguage;
};

export default function PasswordRecoveryForm({ returnTo, language }: Props) {
  const t = (key: AppCopyKey) => appCopy(language, key);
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
          setFormError(supabaseAuthErrorMessage(error, language, "recover"), supabaseAuthErrorField(error, "recover"));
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
      {serviceUnavailable && <AuthStatusNotice language={language} kind="unavailable" />}
      {sent ? (
        <div className="account-auth-notice success" role="status">
          <strong>{t("Enviamos as instruções de verificação")}</strong>
          <p className="account-auth-muted">{t("Consulte sua caixa de entrada e siga o link para ativar o acesso.")}</p>
        </div>
      ) : (
        <form ref={formRef} onSubmit={submit} aria-describedby={formError && !errorField ? "password-recovery-form-error" : undefined}>
          <div className="account-auth-field">
            <label htmlFor="recover-email">{t("E-mail")}</label>
            <input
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
          </div>
          <button className="account-auth-submit" type="submit" disabled={pending}>
            {t("Enviar link de recuperação")}
          </button>
        </form>
      )}
      <hr className="account-auth-divider" />
      <p className="account-auth-switch">
        {t("Já tem acesso?")}{" "}
        <Link to={`${accountRoutes.signIn}?returnTo=${encodeURIComponent(returnTo)}`}>{t("Entrar")}</Link>
      </p>
      {formError && <p id="password-recovery-form-error" ref={errorRef} tabIndex={-1} className="account-auth-error" role="alert">{formError}</p>}
    </>
  );
}
