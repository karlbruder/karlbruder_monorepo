import type { ComponentPropsWithoutRef } from "react";
import "@/features/tournament/staff/components/staff-action-button.css";

export function StaffActionButton({ className, variant = "neutral", ...props }: ComponentPropsWithoutRef<"button"> & { variant?: "neutral" | "primary" }) {
  return <button {...props} className={["staff-action-button", variant === "primary" && "staff-action-button-primary", className].filter(Boolean).join(" ")} />;
}
