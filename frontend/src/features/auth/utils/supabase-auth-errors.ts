import { isAuthRetryableFetchError, isAuthWeakPasswordError, type AuthError } from "@supabase/supabase-js";
import { appCopy } from "@/utils/app-copy";
import type { AppCopyKey, AppLanguage } from "@/utils/app-copy";

export type AuthErrorField = "email" | "password" | "passwordRepeat" | "code";

export type SupabaseAuthErrorContext = "sign_in" | "sign_up" | "recover" | "update_password" | "verify_email" | "resend_verification";

const AUTH_ERROR_COPY: Partial<Record<string, AppCopyKey>> = {
  bad_code_verifier: "Não foi possível concluir o acesso. Tente novamente.",
  captcha_failed: "Não foi possível concluir o acesso. Tente novamente.",
  email_address_invalid: "Informe um endereço de e-mail válido.",
  email_address_not_authorized: "Não foi possível enviar o e-mail para este endereço. Verifique o e-mail informado.",
  email_exists: "Este e-mail já está em uso.",
  email_not_confirmed: "Confirme seu e-mail antes de entrar.",
  email_provider_disabled: "Novas contas por e-mail estão desativadas no momento.",
  flow_state_expired: "Este link expirou ou já foi usado. Solicite um novo link.",
  flow_state_not_found: "Este link expirou ou já foi usado. Solicite um novo link.",
  invalid_credentials: "E-mail ou senha incorretos. Tente novamente.",
  invite_not_found: "Este link expirou ou já foi usado. Solicite um novo link.",
  mfa_verification_failed: "Código incorreto ou expirado. Tente novamente.",
  otp_expired: "Este link expirou ou já foi usado. Solicite um novo link.",
  over_email_send_rate_limit: "Aguarde alguns minutos antes de tentar novamente.",
  over_request_rate_limit: "Aguarde alguns minutos antes de tentar novamente.",
  reauthentication_needed: "Confirme sua identidade antes de alterar a senha.",
  reauthentication_not_valid: "Código incorreto ou expirado. Tente novamente.",
  same_password: "A nova senha precisa ser diferente da senha atual.",
  session_expired: "Sua sessão expirou",
  session_not_found: "Sua sessão expirou",
  signup_disabled: "Novas contas por e-mail estão desativadas no momento.",
  user_already_exists: "Este e-mail já está em uso.",
  user_banned: "Esta conta está suspensa. Entre em contato com a organização.",
  validation_failed: "Informe um endereço de e-mail válido.",
  weak_password: "Use uma senha com pelo menos 8 caracteres, com letras maiúsculas e minúsculas, números e símbolos.",
};

const CONTEXT_ERROR_COPY: Partial<Record<SupabaseAuthErrorContext, Partial<Record<string, AppCopyKey>>>> = {
  verify_email: {
    otp_expired: "Código incorreto ou expirado. Tente novamente.",
    validation_failed: "Código incorreto ou expirado. Tente novamente.",
  },
};

const WEAK_PASSWORD_LENGTH_COPY_KEY: AppCopyKey = "Use pelo menos 8 caracteres na senha.";
const WEAK_PASSWORD_PWNED_COPY_KEY: AppCopyKey =
  "Esta senha apareceu em vazamentos conhecidos. Escolha outra.";

const CONTEXT_FALLBACK: Record<SupabaseAuthErrorContext, AppCopyKey> = {
  sign_in: "Não foi possível entrar. Tente novamente.",
  sign_up: "Não foi possível criar a conta. Tente novamente.",
  recover: "Não foi possível enviar o link de recuperação. Tente novamente.",
  update_password: "Não foi possível atualizar a senha. Tente novamente.",
  verify_email: "Não foi possível verificar o código. Tente novamente.",
  resend_verification: "Não foi possível reenviar o código. Tente novamente.",
};

function readAuthErrorCode(error: AuthError): string | undefined {
  if (typeof error.code === "string" && error.code.length > 0) {
    return error.code;
  }
  return undefined;
}

function weakPasswordCopyKey(error: AuthError): AppCopyKey {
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
): AppCopyKey {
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
  return appCopy(language, supabaseAuthErrorCopyKey(error, context));
}

export function supabaseAuthRedirectErrorCopyKey(
  errorCode: string | null,
  context: SupabaseAuthErrorContext,
): AppCopyKey {
  if (errorCode && AUTH_ERROR_COPY[errorCode]) {
    return AUTH_ERROR_COPY[errorCode]!;
  }
  if (errorCode === "access_denied") {
    return "Este link expirou ou já foi usado. Solicite um novo link.";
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
