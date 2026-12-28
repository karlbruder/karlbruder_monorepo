import type { TournamentStatusSource } from "@/features/brackets/types/tournament-status";
import type { TournamentCatalogFilters } from "@/features/brackets/types/tournament-catalog";
import { tournamentDisplayName } from "@/features/brackets/utils/tournament-display-name";
import { listTournamentStatuses, tournamentStatusRank } from "@/features/brackets/utils/list-tournament-statuses";
import { tournamentLocalCalendarDate } from "@/features/brackets/utils/tournament-local-calendar-date";

function searchable(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function filterTournamentCatalog<T extends TournamentStatusSource & { name: string }>(
  tournaments: readonly T[], filters: TournamentCatalogFilters, now = new Date(),
): T[] {
  const search = searchable(filters.search.trim());
  return tournaments.map(event => ({ event, statuses: Number.isNaN(new Date(event.starts_at).getTime()) ? [] : listTournamentStatuses(event, now) }))
    .filter(({ event, statuses }) => {
      if (!searchable(tournamentDisplayName(event.name, event.starts_at)).includes(search)) return false;
      if (filters.status !== "all" && !statuses.includes(filters.status)) return false;
      if (filters.from || filters.until) {
        const start = new Date(event.starts_at);
        if (Number.isNaN(start.getTime())) return false;
        const day = tournamentLocalCalendarDate(start);
        if (filters.from && day < filters.from) return false;
        if (filters.until && day > filters.until) return false;
      }
      return true;
    })
    .sort((left, right) => {
      const rank = tournamentStatusRank(left.statuses) - tournamentStatusRank(right.statuses);
      if (rank !== 0) return rank;
      const difference = new Date(left.event.starts_at).getTime() - new Date(right.event.starts_at).getTime();
      return left.statuses.includes("concluded") ? -difference : difference;
    })
    .map(({ event }) => event);
}
