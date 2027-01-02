import type { ReactNode } from "react";
import "@/features/tournament/staff/components/review-table.css";

type Props = { children: ReactNode; describedBy?: string } &
  ({ label: string; labelledBy?: never } | { label?: never; labelledBy: string });

export function ReviewTableRegion({ children, label, labelledBy, describedBy }: Props) {
  return <div className="review-table-scroll" role="region" aria-label={label} aria-labelledby={labelledBy} aria-describedby={describedBy} tabIndex={0}>{children}</div>;
}
