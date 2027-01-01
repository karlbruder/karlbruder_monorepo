import type { ComponentPropsWithoutRef } from "react";
import "@/features/tournament/staff/components/staff-action-button.css";

export function StaffActionButton({ className, ...props }: ComponentPropsWithoutRef<"button">) {
  return <button {...props} className={["staff-action-button", className].filter(Boolean).join(" ")} />;
}
