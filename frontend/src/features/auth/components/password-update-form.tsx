import { useTranslation } from "react-i18next";
import { useAuthFormError } from "@/features/auth/hooks/use-auth-form-error";
import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { updateUser } from "@/features/auth/api/auth";
import { isSupabaseAuthServiceUnavailable, supabaseAuthErrorCopyKey, supabaseAuthErrorField } from "@/features/auth/utils/supabase-auth-errors";
import { AuthStatusNotice } from "@/features/auth/components/auth-status-notice";

type Props = {
  onSuccess: () => void;
  children?: ReactNode;
};

export function PasswordUpdateForm({ onSuccess, children }: Props) {
  const { t } = useTranslation("common");
  const [password, setPassword] = useState("");
  const [passwordRepeat, setPasswordRepeat] = useState("");
  const [pending, setPending] = useState(false);
  const { formError, errorField, setFormError, formRef, errorRef } = useAuthFormError();
  const [serviceUnavailable, setServiceUnavailable] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password !== passwordRepeat) {
      setFormError(t("passwordsMustMatch"), "passwordRepeat");
      return;
    }
    setPending(true);
    setFormError(null);
    setServiceUnavailable(false);
    try {
      const { error } = await updateUser({ password });
      if (error) {
        if (isSupabaseAuthServiceUnavailable(error)) {
          setServiceUnavailable(true);
        } else {
          setFormError(t(supabaseAuthErrorCopyKey(error, "update_password")), supabaseAuthErrorField(error, "update_password"));
        }
        return;
      }
      onSuccess();
    } catch {
      setServiceUnavailable(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      {children}
      {serviceUnavailable && <AuthStatusNotice kind="unavailable" />}
      <form ref={formRef} onSubmit={submit} aria-describedby={formError && !errorField ? "password-update-form-error" : undefined}>
        <div className="account-auth-field">
          <label htmlFor="matching-password">{t("newPassword")}</label>
          <input
            id="matching-password"
            name="password"
            aria-invalid={errorField === "password" || undefined}
            aria-describedby={errorField === "password" ? "password-update-form-error" : undefined}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>
        <div className="account-auth-field">
          <label htmlFor="matching-password-repeat">{t("repeatNewPassword")}</label>
          <input
            id="matching-password-repeat"
            name="passwordRepeat"
            aria-invalid={errorField === "passwordRepeat" || undefined}
            aria-describedby={errorField === "passwordRepeat" ? "password-update-form-error" : undefined}
            type="password"
            autoComplete="new-password"
            value={passwordRepeat}
            onChange={(event) => setPasswordRepeat(event.target.value)}
            required
          />
        </div>
        <button className="account-auth-submit" type="submit" disabled={pending}>
          {t("updatePassword")}
        </button>
      </form>
      {formError && <p id="password-update-form-error" ref={errorRef} tabIndex={-1} className="account-auth-error" role="alert">{formError}</p>}
    </>
  );
}
