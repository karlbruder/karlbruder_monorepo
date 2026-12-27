import { useQuery } from "@tanstack/react-query";
import { getBracketCover } from "@/features/brackets/api/documents";

export function useBracketCover(id: number, viewerKey: string) {
  return useQuery({
    queryKey: ["bracket-cover", id, viewerKey],
    queryFn: ({ signal }) => getBracketCover(id, signal),
    staleTime: 60_000,
    refetchInterval: 600_000,
  });
}
