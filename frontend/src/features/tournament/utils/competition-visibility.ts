import type { Tournament } from "@/features/tournament/api/schemas";
import { tournamentLocalCalendarDate } from "@/features/tournament/utils/tournament-local-calendar-date";

export function hasTournamentStarted(tournament: Tournament | undefined, now = new Date()): boolean {
  if (!tournament || typeof tournament.is_internal !== "boolean") return false;
  const start = new Date(tournament.starts_at);
  return !Number.isNaN(start.getTime()) && tournamentLocalCalendarDate(start) <= tournamentLocalCalendarDate(now);
}
