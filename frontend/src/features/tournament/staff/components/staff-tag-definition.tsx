import type { ReactNode } from "react";
import "@/features/tournament/components/tournament-tags.css";

export function StaffTagDefinition({
  name,
  description,
  children,
}: {
  name: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="tag-definition">
      <strong>{name}</strong>
      <p>{description}</p>
      {children}
    </div>
  );
}
