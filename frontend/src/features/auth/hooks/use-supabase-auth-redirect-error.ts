import { useTranslation } from "react-i18next";
import { useState } from "react";
import {
  consumeSupabaseAuthRedirectErrorCode,
  supabaseAuthRedirectErrorCopyKey,
  type SupabaseAuthErrorContext,
} from "@/features/auth/utils/supabase-auth-errors";

export function useSupabaseAuthRedirectError(
  context: SupabaseAuthErrorContext,
): string | null {
  const { t } = useTranslation("common");
  const [errorCode] = useState(consumeSupabaseAuthRedirectErrorCode);
  if (!errorCode) {
    return null;
  }
  return t(supabaseAuthRedirectErrorCopyKey(errorCode, context));
}
