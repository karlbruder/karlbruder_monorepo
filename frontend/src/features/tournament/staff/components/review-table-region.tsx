import type { ReactNode } from "react";
import "@/features/tournament/staff/components/review-table.css";

type Props = { children: ReactNode; label: string; describedBy?: string };

export function ReviewTableRegion({ children, label, describedBy }: Props) {
  return <div className="review-table-scroll" role="region" aria-label={label} aria-describedby={describedBy} tabIndex={0}>{children}</div>;
}
