import type { ReactNode } from "react";
import "@/features/auth/components/account-auth.css";

export function CatalogAccountForm({ children }: { children: ReactNode }) {
  return <div className="account-auth-form-content">{children}</div>;
}

export function CatalogPasswordForm({ children }: { children: ReactNode }) {
  return <div className="account-password-form">{children}</div>;
}
