import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import type { TournamentTag } from "@/features/tournament/api/schemas";
import { useTournamentTags } from "@/features/tournament/hooks/use-tournament-tags";
import { captureSessionScope } from "@/lib/session-scope";

/** The tags of one registration and the unsaved edit of them. */
export function useTagSelection({ userId, tournamentId, queryKey, load, save, onSaved }: {
  userId: string; tournamentId: number | string; queryKey: QueryKey;
  load: (signal: AbortSignal) => Promise<TournamentTag[]>;
  save: (tagIds: number[]) => Promise<TournamentTag[]>;
  onSaved?: () => void;
}) {
  const client = useQueryClient();
  const definitions = useTournamentTags({ userId, tournamentId });
  const selection = useQuery({ queryKey, queryFn: ({ signal }) => load(signal) });
  const [draft, setDraft] = useState<number[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<"error" | "saved" | null>(null);
  const selected = draft ?? selection.data?.map(tag => tag.id) ?? [];
  async function submit(event: FormEvent) {
    event.preventDefault(); if (saving) return;
    setSaving(true); setMessage(null);
    const scope = captureSessionScope();
    try { const saved = await save(selected); if (!scope.isCurrent()) return; client.setQueryData(queryKey, saved); setDraft(null); onSaved?.(); setMessage("saved"); }
    catch { if (scope.isCurrent()) setMessage("error"); }
    finally { setSaving(false); }
  }
  function reset() {
    setDraft(null);
    setMessage(null);
  }
  return { definitions, selection, selected, setDraft, saving, message, submit, reset };
}
