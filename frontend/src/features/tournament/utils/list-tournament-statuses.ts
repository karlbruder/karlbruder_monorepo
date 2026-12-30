import type { TournamentStatus, TournamentStatusSource } from "@/features/tournament/types/tournament-status";
import {
  addTournamentLocalCalendarMonths,
  tournamentLocalCalendarDate,
} from "@/features/tournament/utils/tournament-local-calendar-date";

function registrationHasClosed(event: TournamentStatusSource, now: Date): boolean {
  if (event.is_registration_closed) return true;
  if (!event.registration_opens_on || !event.registration_closes_on) return false;
  return tournamentLocalCalendarDate(now) > event.registration_closes_on;
}

function registrationIsOpen(event: TournamentStatusSource, now: Date): boolean {
  if (event.is_registration_closed) return false;
  if (!event.registration_opens_on || !event.registration_closes_on) return false;
  const today = tournamentLocalCalendarDate(now);
  return today >= event.registration_opens_on && today <= event.registration_closes_on;
}

function distanceStatus(event: TournamentStatusSource, now: Date): "future" | "upcoming" {
  const today = tournamentLocalCalendarDate(now);
  const startDay = tournamentLocalCalendarDate(new Date(event.starts_at));
  return startDay > addTournamentLocalCalendarMonths(today, 3) ? "future" : "upcoming";
}

export function listTournamentStatuses(event: TournamentStatusSource, now = new Date()): TournamentStatus[] {
  const startsAt = new Date(event.starts_at);
  const endsAt = event.ends_at ? new Date(event.ends_at) : startsAt;
  const today = tournamentLocalCalendarDate(now);

  if (today > tournamentLocalCalendarDate(endsAt)) return ["concluded"];
  if (today >= tournamentLocalCalendarDate(startsAt)) return ["live"];
  if (registrationHasClosed(event, now)) return ["comingSoon", "registrationClosed"];

  const distance = distanceStatus(event, now);
  if (!registrationIsOpen(event, now)) return [distance];
  if (distance === "future") return ["future", "registrationOpen"];
  return ["registrationOpen"];
}

export function tournamentStatusRank(statuses: TournamentStatus[]): number {
  if (statuses.includes("live")) return 0;
  if (statuses.includes("comingSoon")) return 1;
  if (statuses.includes("upcoming") || statuses.includes("registrationOpen")) return 2;
  if (statuses.includes("future")) return 3;
  return 4;
}
