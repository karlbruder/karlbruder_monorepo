import { useTranslation } from "react-i18next";
import { type AppLanguage } from "@/lib/i18n";
import { useAuthFormError } from "@/features/auth/hooks/use-auth-form-error";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { accountRoutes } from "@/config/account-routes";
import { resend, verifyOtp } from "@/features/auth/api/auth";
import { isSupabaseAuthServiceUnavailable, supabaseAuthErrorMessage, supabaseAuthErrorField } from "@/features/auth/utils/supabase-auth-errors";
import { AuthStatusNotice } from "@/features/auth/components/auth-status-notice";

type Props = {
  email: string;
  returnTo: string;
  language: AppLanguage;
  onVerified: () => void;
};

export default function EmailVerificationForm({ email, returnTo, language, onVerified }: Props) {
  const { t } = useTranslation("common", { lng: language });
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const { formError, errorField, setFormError, formRef, errorRef } = useAuthFormError();
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [serviceUnavailable, setServiceUnavailable] = useState(false);

  const resetFeedback = () => {
    setFormError(null);
    setResendNotice(null);
    setServiceUnavailable(false);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (verifying || resending) return;
    resetFeedback();
    setVerifying(true);
    try {
      const { error } = await verifyOtp({ email, token: code.replace(/\s+/g, ""), type: "email" });
      if (error) {
        if (isSupabaseAuthServiceUnavailable(error)) {
          setServiceUnavailable(true);
        } else {
          setFormError(supabaseAuthErrorMessage(error, language, "verify_email"), supabaseAuthErrorField(error, "verify_email"));
        }
        return;
      }
      onVerified();
    } catch {
      setServiceUnavailable(true);
    } finally {
      setVerifying(false);
    }
  };

  const resendCode = async () => {
    if (verifying || resending) return;
    resetFeedback();
    setResending(true);
    try {
      const { error } = await resend({ type: "signup", email });
      if (error) {
        if (isSupabaseAuthServiceUnavailable(error)) {
          setServiceUnavailable(true);
        } else {
          setFormError(supabaseAuthErrorMessage(error, language, "resend_verification"));
        }
        return;
      }
      setResendNotice(t("verificationCodeResentNotice"));
    } catch {
      setServiceUnavailable(true);
    } finally {
      setResending(false);
    }
  };

  return (
    <>
      {serviceUnavailable && <AuthStatusNotice language={language} kind="unavailable" />}
      <div className="account-auth-notice success" role="status">
        <strong>{t("sentCodeToEmail")}</strong>
        <p className="account-auth-muted">{t("emailCodeInstructions")}</p>
      </div>
      <p>{email}</p>
      <form ref={formRef} onSubmit={submit} aria-describedby={formError && !errorField ? "email-verification-form-error" : undefined}>
        <div className="account-auth-field">
          <label htmlFor="email-verification-code">{t("verificationCode")}</label>
          <input
            id="email-verification-code"
            name="code"
            aria-invalid={errorField === "code" || undefined}
            aria-describedby={errorField === "code" ? "email-verification-form-error" : undefined}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            required
          />
        </div>
        <button className="account-auth-submit" type="submit" disabled={verifying || resending}>
          {t("verifyEmail")}
        </button>
      </form>
      <button className="account-auth-text-button" type="button" onClick={resendCode} disabled={verifying || resending}>
        {t("resendCode")}
      </button>
      {resendNotice && <p className="account-auth-muted" role="status">{resendNotice}</p>}
      {formError && <p id="email-verification-form-error" ref={errorRef} tabIndex={-1} className="account-auth-error" role="alert">{formError}</p>}
      <hr className="account-auth-divider" />
      <p className="account-auth-switch">
        {t("wrongEmail")}{" "}
        <Link to={`${accountRoutes.signUp}?returnTo=${encodeURIComponent(returnTo)}`}>{t("useAnotherEmail")}</Link>
      </p>
      <p className="account-auth-switch">
        {t("alreadyHaveAccount")}{" "}
        <Link to={`${accountRoutes.signIn}?returnTo=${encodeURIComponent(returnTo)}`}>{t("signIn")}</Link>
      </p>
      <p className="account-auth-switch">
        <Link to={`${accountRoutes.recover}?returnTo=${encodeURIComponent(returnTo)}`}>{t("forgotMyPassword")}</Link>
      </p>
    </>
  );
}
