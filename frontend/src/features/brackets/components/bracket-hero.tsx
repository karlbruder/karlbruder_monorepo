import type { ReactNode } from "react";
import type { Overview } from "@/features/brackets/api/schemas";
import { tournamentDisplayName } from "@/utils/tournament-display-name";

export function BracketHero({ tournament, eyebrow, compact, children }: {
  tournament: Overview;
  eyebrow: string;
  compact: boolean;
  children?: ReactNode;
}) {
  return <header className={`bc-hero ${compact ? "bc-hero-compact" : ""}`}>
    <div className="bc-hero-copy">
      <small>KARLBRÜDER / {eyebrow}</small>
      <h1>{tournamentDisplayName(tournament.name, tournament.starts_at)}</h1>
      {tournament.location && <p>{tournament.location}</p>}
      {children}
    </div>
    <div className="bc-hero-emblem" aria-hidden="true">⚔</div>
  </header>;
}
