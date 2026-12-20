import { i18n, type TranslationKey, type AppLanguage } from "@/lib/i18n";
import { isAuthRetryableFetchError, isAuthWeakPasswordError, type AuthError } from "@supabase/supabase-js";

export type AuthErrorField = "email" | "password" | "passwordRepeat" | "code";

export type SupabaseAuthErrorContext = "sign_in" | "sign_up" | "recover" | "update_password" | "verify_email" | "resend_verification";

const AUTH_ERROR_COPY: Partial<Record<string, TranslationKey>> = {
  bad_code_verifier: "unableToCompleteSignIn",
  captcha_failed: "unableToCompleteSignIn",
  email_address_invalid: "enterValidEmailAddress",
  email_address_not_authorized: "unableToSendEmailToAddress",
  email_exists: "emailAlreadyInUse",
  email_not_confirmed: "confirmEmailBeforeSigningIn",
  email_provider_disabled: "emailSignUpDisabledAtMoment",
  flow_state_expired: "linkExpiredOrUsed",
  flow_state_not_found: "linkExpiredOrUsed",
  invalid_credentials: "incorrectEmailPassword",
  invite_not_found: "linkExpiredOrUsed",
  mfa_verification_failed: "incorrectExpiredCode",
  otp_expired: "linkExpiredOrUsed",
  over_email_send_rate_limit: "waitFewMinutesBeforeTrying",
  over_request_rate_limit: "waitFewMinutesBeforeTrying",
  reauthentication_needed: "confirmIdentityBeforeChangingPassword",
  reauthentication_not_valid: "incorrectExpiredCode",
  same_password: "newPasswordMustDiffer",
  session_expired: "sessionExpired",
  session_not_found: "sessionExpired",
  signup_disabled: "emailSignUpDisabledAtMoment",
  user_already_exists: "emailAlreadyInUse",
  user_banned: "accountSuspendedContactOrganizers",
  validation_failed: "enterValidEmailAddress",
  weak_password: "passwordPolicyRequirements",
};

const CONTEXT_ERROR_COPY: Partial<Record<SupabaseAuthErrorContext, Partial<Record<string, TranslationKey>>>> = {
  verify_email: {
    otp_expired: "incorrectExpiredCode",
    validation_failed: "incorrectExpiredCode",
  },
};

const WEAK_PASSWORD_LENGTH_COPY_KEY: TranslationKey = "passwordMinimumLength";
const WEAK_PASSWORD_PWNED_COPY_KEY: TranslationKey =
  "passwordFoundInBreach";

const CONTEXT_FALLBACK: Record<SupabaseAuthErrorContext, TranslationKey> = {
  sign_in: "unableToSignYouIn",
  sign_up: "unableToCreateAccount",
  recover: "unableToSendRecoveryLink",
  update_password: "unableToUpdatePassword",
  verify_email: "unableToVerifyCode",
  resend_verification: "unableToResendCode",
};

function readAuthErrorCode(error: AuthError): string | undefined {
  if (typeof error.code === "string" && error.code.length > 0) {
    return error.code;
  }
  return undefined;
}

function weakPasswordCopyKey(error: AuthError): TranslationKey {
  if (isAuthWeakPasswordError(error)) {
    if (error.reasons.includes("pwned")) {
      return WEAK_PASSWORD_PWNED_COPY_KEY;
    }
    if (error.reasons.includes("length") && !error.reasons.includes("characters")) {
      return WEAK_PASSWORD_LENGTH_COPY_KEY;
    }
  }
  return AUTH_ERROR_COPY.weak_password!;
}

function isSupabaseAuthError(error: unknown): error is AuthError {
  return typeof error === "object" && error !== null && "__isAuthError" in error;
}

export function supabaseAuthErrorField(error: unknown, context: SupabaseAuthErrorContext): AuthErrorField | null {
  if (!isSupabaseAuthError(error)) return null;
  const code = readAuthErrorCode(error);
  if (context === "verify_email") return code === "otp_expired" || code === "validation_failed" ? "code" : null;
  if (context === "resend_verification") return null;
  if (code === "weak_password" || code === "same_password") return context === "recover" ? null : "password";
  if (context === "update_password") return null;
  if (["email_address_invalid", "email_address_not_authorized", "email_exists", "user_already_exists", "email_not_confirmed"].includes(code ?? "")) return "email";
  if (code === "validation_failed") return "email";
  return null;
}

export function isSupabaseAuthServiceUnavailable(error: unknown): boolean {
  return isAuthRetryableFetchError(error);
}

export function supabaseAuthErrorCopyKey(
  error: unknown,
  context: SupabaseAuthErrorContext,
): TranslationKey {
  if (!isSupabaseAuthError(error)) {
    return CONTEXT_FALLBACK[context];
  }
  const code = readAuthErrorCode(error);
  if (code === "weak_password") {
    return weakPasswordCopyKey(error);
  }
  const contextCopy = code ? CONTEXT_ERROR_COPY[context]?.[code] : undefined;
  if (contextCopy) {
    return contextCopy;
  }
  if (code && AUTH_ERROR_COPY[code]) {
    return AUTH_ERROR_COPY[code]!;
  }
  return CONTEXT_FALLBACK[context];
}

export function supabaseAuthErrorMessage(
  error: unknown,
  language: AppLanguage,
  context: SupabaseAuthErrorContext,
): string {
  return i18n.t(supabaseAuthErrorCopyKey(error, context), { lng: language, ns: "common" });
}

export function supabaseAuthRedirectErrorCopyKey(
  errorCode: string | null,
  context: SupabaseAuthErrorContext,
): TranslationKey {
  if (errorCode && AUTH_ERROR_COPY[errorCode]) {
    return AUTH_ERROR_COPY[errorCode]!;
  }
  if (errorCode === "access_denied") {
    return "linkExpiredOrUsed";
  }
  return CONTEXT_FALLBACK[context];
}

function readRedirectErrorCodeFromHash(): string | null {
  const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash;
  if (!hash) {
    return null;
  }
  const params = new URLSearchParams(hash);
  return params.get("error_code") ?? params.get("error");
}

export function consumeSupabaseAuthRedirectErrorCode(): string | null {
  const errorCode = readRedirectErrorCodeFromHash();
  if (!errorCode) {
    return null;
  }
  const url = new URL(window.location.href);
  url.hash = "";
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
  return errorCode;
}
