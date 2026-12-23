import { useId, type ReactNode } from "react";
import "@/features/tournament/components/tournament-documents.css";

export function StaffPolicyRow({
  label,
  summary,
  actions,
  children,
}: {
  label: string;
  summary?: ReactNode;
  actions: ReactNode;
  children?: ReactNode;
}) {
  const titleId = `${useId()}-title`;

  return (
    <section className="staff-policy-row" aria-labelledby={titleId}>
      <div className="staff-policy-heading">
        <div>
          <h3 id={titleId}>{label}</h3>
          {summary}
        </div>
        <div className="staff-policy-actions">{actions}</div>
      </div>
      {children}
    </section>
  );
}
