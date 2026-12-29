import { useEffect, useState } from "react";
import type { TournamentCatalogFilters } from "@/features/tournament/types/tournament-catalog";
import type { TournamentStatusSource } from "@/features/tournament/types/tournament-status";
import { filterTournamentCatalog } from "@/features/tournament/utils/filter-tournament-catalog";

const pageSize = 20;
const initialFilters: TournamentCatalogFilters = { search: "", status: "all", from: "", until: "" };

const statuses = ["all", "future", "upcoming", "comingSoon", "live", "concluded", "registrationOpen", "registrationClosed"] as const;

function savedCatalog(key: string) {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (!value || typeof value !== "object" || !value.filters || typeof value.filters !== "object") return null;
    const { search, status, from, until } = value.filters;
    if (typeof search !== "string" || typeof from !== "string" || typeof until !== "string" || !statuses.includes(status)) return null;
    if (!Number.isSafeInteger(value.page) || value.page < 0) return null;
    return { filters: { search, status, from, until } as TournamentCatalogFilters, page: value.page as number };
  } catch {
    return null;
  }
}

export function useTournamentCatalog<T extends TournamentStatusSource & { name: string }>(tournaments: readonly T[], scope: string) {
  const key = `tournament-catalog:${scope}`;
  const [saved] = useState(() => savedCatalog(key));
  const [filters, setFilters] = useState(saved?.filters ?? initialFilters);
  const [page, setPage] = useState(saved?.page ?? 0);
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify({ filters, page }));
    } catch {
      // The catalog remains usable when browser storage is unavailable.
    }
  }, [filters, page, key]);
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
