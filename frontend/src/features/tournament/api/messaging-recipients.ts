import { apiFetch } from "@/lib/api-client";

export type TournamentMessageRecipient = {
  user_id: string;
  name: string;
  email: string | null;
};

export async function getTournamentMessageRecipients(userId: string, tournamentId: string, signal?: AbortSignal): Promise<TournamentMessageRecipient[]> {
  const response = await apiFetch(`/staff/tournaments/${encodeURIComponent(tournamentId)}/messaging-recipients`, { signal }, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new Error(`http-${response.status}`);
  const rows = await response.json() as TournamentMessageRecipient[];
  return [...new Map(rows.map(row => [row.user_id, row])).values()];
}
