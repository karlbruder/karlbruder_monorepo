export function tournamentRegistrationPath(tournamentId: number, registrationNumber?: string): string {
  const path = `/tournaments/${tournamentId}/registration`;
  if (!registrationNumber) return path;
  return `${path}?registration_number=${encodeURIComponent(registrationNumber)}`;
}

export function parseTournamentId(value: string | null | undefined): number | undefined {
  if (value == null || !/^[1-9]\d*$/.test(value)) return undefined;
  const tournamentId = Number(value);
  return Number.isSafeInteger(tournamentId) ? tournamentId : undefined;
}
