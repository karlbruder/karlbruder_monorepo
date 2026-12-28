import { expect, it } from "vitest";
import { filterTournamentCatalog } from "@/features/tournament/utils/filter-tournament-catalog";
import type { TournamentCatalogFilters } from "@/features/tournament/types/tournament-catalog";

const now = new Date("2026-12-27T12:00:00Z");
const filters: TournamentCatalogFilters = { search: "", status: "all", from: "", until: "" };
const event = { name: "Torneio Águia", starts_at: "2027-01-16T03:00:00Z", ends_at: "2027-01-17T03:00:00Z", registration_opens_on: "2026-12-01", registration_closes_on: "2027-01-16" };

it("combines display-name, status and inclusive start-date filters (CAT-001)", () => {
  const other = { ...event, name: "Outro torneio", starts_at: "2027-02-16T12:00:00Z" };
  const result = filterTournamentCatalog([event, other], { search: "AGUIA 2027", status: "registrationOpen", from: "2027-01-16", until: "2027-01-16" }, now);
  expect(result).toEqual([event]);
  expect(filterTournamentCatalog([event], { ...filters, status: "concluded" }, now)).toEqual([]);
});

it("uses the displayed UTC−03:00 day and excludes unknown dates from an active range", () => {
  const lateEvening = { ...event, starts_at: "2027-01-17T01:00:00Z" };
  expect(filterTournamentCatalog([lateEvening], { ...filters, until: "2027-01-16" }, now)).toEqual([lateEvening]);
  expect(filterTournamentCatalog([{ ...event, starts_at: "unknown" }], { ...filters, from: "2027-01-01" }, now)).toEqual([]);
});

it("matches overlapping displayed statuses and preserves live-first catalog ordering", () => {
  const future = { ...event, starts_at: "2027-06-01T12:00:00Z", ends_at: "2027-06-02T12:00:00Z", registration_closes_on: "2027-06-01" };
  const live = { ...event, name: "Live", starts_at: "2026-12-26T12:00:00Z", ends_at: "2026-12-28T12:00:00Z" };
  expect(filterTournamentCatalog([future, event, live], filters, now)).toEqual([live, event, future]);
  expect(filterTournamentCatalog([future], { ...filters, status: "future" }, now)).toEqual([future]);
  expect(filterTournamentCatalog([future], { ...filters, status: "registrationOpen" }, now)).toEqual([future]);
});
