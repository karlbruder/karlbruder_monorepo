export function tournamentYear(startsAt: string) {
  const date = new Date(startsAt);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("pt-BR", { year: "numeric", timeZone: "America/Sao_Paulo" }).format(date);
}

export function tournamentDisplayName(name: string, startsAt: string) {
  const year = tournamentYear(startsAt);
  const title = name.trim();
  if (!year) return title;
  // Replace an existing trailing edition year rather than duplicating it.
  return `${title.replace(/\s+(?:19|20)\d{2}$/, "")} ${year}`;
}
