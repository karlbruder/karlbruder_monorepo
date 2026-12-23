export function parseTournamentId(value: string | null | undefined): number | undefined {
  if (value == null || !/^[1-9]\d*$/.test(value)) return undefined;
  const tournamentId = Number(value);
  return Number.isSafeInteger(tournamentId) ? tournamentId : undefined;
}
