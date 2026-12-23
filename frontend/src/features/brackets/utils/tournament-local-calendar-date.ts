const tournamentLocalOffsetMs = 3 * 60 * 60 * 1000;

export function tournamentLocalCalendarDate(instant: Date): string {
  return new Date(instant.getTime() - tournamentLocalOffsetMs).toISOString().slice(0, 10);
}

export function addTournamentLocalCalendarMonths(calendarDate: string, months: number): string {
  const [year, month, day] = calendarDate.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDay);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}
