import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useTournamentCatalog } from "@/features/tournament/hooks/use-tournament-catalog";

afterEach(() => { sessionStorage.clear(); vi.useRealTimers(); });

it("restores catalog filters and page after returning while keeping staff and public state separate", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
  const events = Array.from({ length: 45 }, (_, index) => ({ name: `Event ${index}`, starts_at: "2030-01-01T12:00:00Z", ends_at: null }));
  const first = renderHook(() => useTournamentCatalog(events, "public"));
  act(() => first.result.current.updateFilters({ search: "Event", status: "future", from: "2029-01-01", until: "2031-01-01" }));
  act(() => first.result.current.setPage(1));
  first.unmount();

  const restored = renderHook(() => useTournamentCatalog(events, "public"));
  expect(restored.result.current.filters).toEqual({ search: "Event", status: "future", from: "2029-01-01", until: "2031-01-01" });
  expect(restored.result.current.page).toBe(1);
  const staff = renderHook(() => useTournamentCatalog(events, "staff:one"));
  expect(staff.result.current.filters.search).toBe("");
  expect(staff.result.current.page).toBe(0);
});
