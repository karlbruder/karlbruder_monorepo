import { describe, expect, it } from "vitest";
import { AuthApiError, AuthRetryableFetchError, AuthWeakPasswordError } from "@supabase/supabase-js";
import {
  consumeSupabaseAuthRedirectErrorCode,
  isSupabaseAuthServiceUnavailable,
  supabaseAuthErrorCopyKey,
  supabaseAuthErrorMessage,
  supabaseAuthRedirectErrorCopyKey,
} from "@/features/auth/utils/supabase-auth-errors";

function authApiError(code: string, message: string): AuthApiError {
  return new AuthApiError(message, 422, code);
}

describe("isSupabaseAuthServiceUnavailable", () => {
  it("returns true for AuthRetryableFetchError from the Supabase client", () => {
    expect(isSupabaseAuthServiceUnavailable(new AuthRetryableFetchError("Failed to fetch", 0))).toBe(true);
  });

  it("returns false for mapped API errors such as invalid_credentials", () => {
    expect(isSupabaseAuthServiceUnavailable(authApiError("invalid_credentials", "Invalid login credentials"))).toBe(
      false,
    );
  });
});

describe("supabaseAuthErrorCopyKey", () => {
  it("maps weak_password to the app password policy message", () => {
    expect(supabaseAuthErrorCopyKey(authApiError("weak_password", "Password should contain..."), "update_password")).toBe(
      "Use uma senha com pelo menos 8 caracteres, com letras maiúsculas e minúsculas, números e símbolos.",
    );
  });

  it("maps AuthWeakPasswordError from updateUser to friendly copy", () => {
    const error = new AuthWeakPasswordError("Password should contain at least one character of each", 422, ["characters"]);
    expect(supabaseAuthErrorCopyKey(error, "update_password")).toBe(
      "Use uma senha com pelo menos 8 caracteres, com letras maiúsculas e minúsculas, números e símbolos.",
    );
  });

  it("maps invalid_credentials to a generic sign-in failure message", () => {
    expect(supabaseAuthErrorCopyKey(authApiError("invalid_credentials", "Invalid login credentials"), "sign_in")).toBe(
      "E-mail ou senha incorretos. Tente novamente.",
    );
  });

  it("maps otp_expired to the code copy in verify_email and to the link copy in recover", () => {
    const error = authApiError("otp_expired", "Token has expired or is invalid");
    expect(supabaseAuthErrorCopyKey(error, "verify_email")).toBe("Código incorreto ou expirado. Tente novamente.");
    expect(supabaseAuthErrorCopyKey(error, "recover")).toBe("Este link expirou ou já foi usado. Solicite um novo link.");
  });

  it("maps validation_failed to the code copy in verify_email", () => {
    expect(supabaseAuthErrorCopyKey(authApiError("validation_failed", "bad"), "verify_email")).toBe(
      "Código incorreto ou expirado. Tente novamente.",
    );
  });

  it("falls back to the verification and resend messages when the code is unknown", () => {
    const error = authApiError("unexpected_failure", "fail");
    expect(supabaseAuthErrorCopyKey(error, "verify_email")).toBe("Não foi possível verificar o código. Tente novamente.");
    expect(supabaseAuthErrorCopyKey(error, "resend_verification")).toBe(
      "Não foi possível reenviar o código. Tente novamente.",
    );
  });

  it("falls back to the flow-specific message when the code is unknown", () => {
    expect(supabaseAuthErrorCopyKey(authApiError("unexpected_failure", "fail"), "sign_up")).toBe(
      "Não foi possível criar a conta. Tente novamente.",
    );
  });
});

describe("supabaseAuthErrorMessage", () => {
  it("returns English copy when the UI language is English", () => {
    expect(
      supabaseAuthErrorMessage(authApiError("email_exists", "exists"), "en", "sign_up"),
    ).toBe("This email is already in use.");
  });
});

describe("supabaseAuthRedirectErrorCopyKey", () => {
  it("maps otp_expired from redirect hashes to the expired link message", () => {
    expect(supabaseAuthRedirectErrorCopyKey("otp_expired", "update_password")).toBe(
      "Este link expirou ou já foi usado. Solicite um novo link.",
    );
  });
});

describe("consumeSupabaseAuthRedirectErrorCode", () => {
  it("reads error_code from the hash and clears it from the location", () => {
    window.history.replaceState({}, "", "/account/new-password#error_code=otp_expired");

    expect(consumeSupabaseAuthRedirectErrorCode()).toBe("otp_expired");
    expect(window.location.hash).toBe("");
  });
});
