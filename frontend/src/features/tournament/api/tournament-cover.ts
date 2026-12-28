import { apiFetch } from "@/lib/api-client";

export async function getTournamentCover(id: number, signal?: AbortSignal): Promise<{ url: string | null }> {
  const response = await apiFetch(`/tournaments/${id}/bracket-cover`, { signal }, { authentication: "optional" });
  if (!response.ok) throw new Error("Could not load the tournament cover");
  return response.json();
}
