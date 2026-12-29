import type { ReactNode } from "react";
import type { Overview } from "@/features/brackets/api/schemas";
import { PageHeader } from "@/components/page-header";
import { tournamentDisplayName } from "@/utils/tournament-display-name";

export function BracketHero({ tournament, eyebrow, children, currentLabel }: {
  tournament: Overview;
  eyebrow: string;
  compact: boolean;
  currentLabel?: string;
  children?: ReactNode;
}) {
  return <PageHeader eyebrow={eyebrow} title={tournamentDisplayName(tournament.name, tournament.starts_at)} currentLabel={currentLabel}>
    {tournament.location && <p>{tournament.location}</p>}
    {children}
  </PageHeader>;
}
