import type { ReactNode } from "react";
import "@/features/tournament/components/tournament-page-header.css";

export function TournamentPageHeader({ eyebrow, title, id, children }: { eyebrow: string; title: string; id?: string; children?: ReactNode }) {
  return <header className="tournament-page-header">
    <p className="tournament-page-eyebrow">{eyebrow}</p>
    <h1 id={id}>{title}</h1>
    {children}
  </header>;
}
