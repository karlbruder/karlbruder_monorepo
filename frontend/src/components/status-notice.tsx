import type { ReactNode } from "react";
import "@/components/status-notice.css";

type Props = {
  variant: "info" | "success" | "error";
  children: ReactNode;
};

export function StatusNotice({ variant, children }: Props) {
  return <div className={`status-notice status-notice-${variant}`} role={variant === "error" ? "alert" : "status"}>{children}</div>;
}
