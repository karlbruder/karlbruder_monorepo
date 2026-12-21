export function findMonomachiaTournament<Tournament extends { name: string; starts_at: string }>(
  tournaments: Tournament[],
): Tournament | undefined {
  const matches = tournaments.filter((event) =>
    /^Monomachia\b/i.test(event.name) && new Date(event.starts_at).getUTCFullYear() === 2027,
  );
  return matches.length === 1 ? matches[0] : undefined;
}
