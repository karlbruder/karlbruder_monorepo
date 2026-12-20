import { i18n, type AppLanguage } from "@/lib/i18n";
import { useState } from "react";
import {
  consumeSupabaseAuthRedirectErrorCode,
  supabaseAuthRedirectErrorCopyKey,
  type SupabaseAuthErrorContext,
} from "@/features/auth/utils/supabase-auth-errors";

export function useSupabaseAuthRedirectError(
  language: AppLanguage,
  context: SupabaseAuthErrorContext,
): string | null {
  const [errorCode] = useState(consumeSupabaseAuthRedirectErrorCode);
  if (!errorCode) {
    return null;
  }
  return i18n.t(supabaseAuthRedirectErrorCopyKey(errorCode, context), { lng: language, ns: "common" });
}
