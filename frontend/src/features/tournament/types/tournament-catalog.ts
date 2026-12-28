import type { TournamentStatus } from "@/features/tournament/types/tournament-status";

export type TournamentCatalogFilters = {
  search: string;
  status: TournamentStatus | "all";
  from: string;
  until: string;
};
