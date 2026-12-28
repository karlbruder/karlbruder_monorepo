import { useState } from "react";
import type { TournamentCatalogFilters } from "@/features/tournament/types/tournament-catalog";
import type { TournamentStatusSource } from "@/features/tournament/types/tournament-status";
import { filterTournamentCatalog } from "@/features/tournament/utils/filter-tournament-catalog";

const pageSize = 20;
const initialFilters: TournamentCatalogFilters = { search: "", status: "all", from: "", until: "" };

export function useTournamentCatalog<T extends TournamentStatusSource & { name: string }>(tournaments: readonly T[]) {
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(0);
  const matching = filterTournamentCatalog(tournaments, filters);
  const pages = Math.max(1, Math.ceil(matching.length / pageSize));
  const currentPage = Math.min(page, pages - 1);

  function updateFilters(next: TournamentCatalogFilters) {
    setFilters(next);
    setPage(0);
  }

  return {
    filters, updateFilters, page: currentPage, pages, setPage,
    total: matching.length,
    items: matching.slice(currentPage * pageSize, (currentPage + 1) * pageSize),
  };
}
