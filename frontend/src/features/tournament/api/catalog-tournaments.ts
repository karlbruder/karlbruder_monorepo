import type { CatalogTournament } from "@/features/tournament/api/schemas";
import { apiFetch } from "@/lib/api-client";

export async function getTournaments(
  signal: AbortSignal
): Promise<CatalogTournament[]> {
  const tournaments: CatalogTournament[] = [];
  let offset = 0;

  while (true) {
    const response = await apiFetch(
      `/tournaments?limit=100&offset=${offset}`,
      { signal },
      { authentication: "optional" }
    );

    if (!response.ok) {
      throw new Error("Could not load tournaments");
    }

    const data = await response.json();

    tournaments.push(...data.items);
    offset += data.items.length;

    if (offset >= data.total || data.items.length === 0) {
      break;
    }
  }

  return tournaments;
}
