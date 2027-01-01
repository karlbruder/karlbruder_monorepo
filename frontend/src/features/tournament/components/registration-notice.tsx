import type { ComponentPropsWithoutRef } from "react";
import "@/features/tournament/components/registration-notice.css";

type Props = ComponentPropsWithoutRef<"p"> & {
  as?: "p" | "div";
  variant?: "info" | "success" | "error" | "waitlist";
};

export function RegistrationNotice({ as: Element = "p", variant = "info", className, ...props }: Props) {
  return <Element {...props} className={["registration-notice", variant !== "info" && `registration-notice-${variant}`, className].filter(Boolean).join(" ")} />;
}
