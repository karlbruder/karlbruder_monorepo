import { useEffect, useRef, useState } from "react";

import type { AuthErrorField } from "@/features/auth/utils/supabase-auth-errors";

export function useAuthFormError() {
  const [error, setError] = useState<{ message: string; field: AuthErrorField | null } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!error) return;
    if (error.field) {
      formRef.current?.querySelector<HTMLInputElement>(`[name="${error.field}"]`)?.focus();
    } else {
      errorRef.current?.focus();
    }
  }, [error]);

  return {
    formError: error?.message ?? null,
    errorField: error?.field ?? null,
    setFormError: (message: string | null, field: AuthErrorField | null = null) =>
      setError(message ? { message, field } : null),
    formRef,
    errorRef,
  };
}
