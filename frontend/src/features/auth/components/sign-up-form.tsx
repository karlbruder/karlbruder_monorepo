import { useTranslation } from "react-i18next";
import { type TranslationKey, type AppLanguage } from "@/lib/i18n";
import { useAuthFormError } from "@/features/auth/hooks/use-auth-form-error";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { accountRoutes } from "@/config/account-routes";
import { signUp } from "@/features/auth/api/auth";
import { isSupabaseAuthServiceUnavailable, supabaseAuthErrorMessage, supabaseAuthErrorField } from "@/features/auth/utils/supabase-auth-errors";
import { AuthStatusNotice } from "@/features/auth/components/auth-status-notice";
import { GoogleSignInButton } from "@/features/auth/components/google-sign-in-button";

type Props = {
  returnTo: string;
  onSuccess: (email: string, hasSession: boolean) => void;
  language: AppLanguage;
  authLoading: boolean;
  authError: TranslationKey | null;
  onGoogleSignIn: () => Promise<void>;
};

export default function SignUpForm({ returnTo, onSuccess, language, authLoading, authError, onGoogleSignIn }: Props) {
  const { t } = useTranslation("common", { lng: language });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const { formError, errorField, setFormError, formRef, errorRef } = useAuthFormError();
  const [serviceUnavailable, setServiceUnavailable] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setServiceUnavailable(false);
    setPending(true);
    try {
      const { data, error } = await signUp({ email, password });
      if (error) {
        if (isSupabaseAuthServiceUnavailable(error)) {
          setServiceUnavailable(true);
        } else {
          setFormError(supabaseAuthErrorMessage(error, language, "sign_up"), supabaseAuthErrorField(error, "sign_up"));
        }
        return;
      }
      onSuccess(email, Boolean(data.session));
    } catch {
      setServiceUnavailable(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      {serviceUnavailable && <AuthStatusNotice language={language} kind="unavailable" />}
      {authError && <p className="account-auth-error" role="alert">{t(authError)}</p>}
      <GoogleSignInButton language={language} loading={authLoading} onSignIn={onGoogleSignIn} />
      <p className="account-auth-or">{t("useEmail")}</p>
      <form ref={formRef} onSubmit={submit} aria-describedby={formError && !errorField ? "sign-up-form-error" : undefined}>
        <div className="account-auth-field">
          <label htmlFor="sign-up-email">{t("email")}</label>
          <input
            id="sign-up-email"
            name="email"
            aria-invalid={errorField === "email" || undefined}
            aria-describedby={errorField === "email" ? "sign-up-form-error" : undefined}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <div className="account-auth-field">
          <label htmlFor="sign-up-password">{t("password")}</label>
          <input
            id="sign-up-password"
            name="password"
            aria-invalid={errorField === "password" || undefined}
            aria-describedby={errorField === "password" ? "sign-up-form-error" : undefined}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>
        <button className="account-auth-submit" type="submit" disabled={pending}>
          {t("createMyAccount")}
        </button>
      </form>
      <hr className="account-auth-divider" />
      <p className="account-auth-switch">
        {t("alreadyHaveAccount")}{" "}
        <Link to={`${accountRoutes.signIn}?returnTo=${encodeURIComponent(returnTo)}`}>{t("signIn")}</Link>
      </p>
      {formError && <p id="sign-up-form-error" ref={errorRef} tabIndex={-1} className="account-auth-error" role="alert">{formError}</p>}
    </>
  );
}
