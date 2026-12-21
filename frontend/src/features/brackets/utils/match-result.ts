import type { Match } from "@/features/brackets/api/competition";

type MatchResult =
  | { kind: "win"; side: "a" | "b"; walkover: boolean }
  | { kind: "draw" }
  | { kind: "absent" };

// Use the same outcome precedence as the backend ranking.
export function matchResult(match: Pick<Match, "confirmed" | "outcome" | "score_a" | "score_b">): MatchResult | null {
  if (!match.confirmed) return null;
  if (match.outcome === "both_absent") return { kind: "absent" };
  if (match.outcome === "a_absent") return { kind: "win", side: "b", walkover: true };
  if (match.outcome === "b_absent") return { kind: "win", side: "a", walkover: true };
  if (match.outcome !== "normal") return null;
  if (match.score_a === match.score_b) return { kind: "draw" };
  return { kind: "win", side: match.score_a > match.score_b ? "a" : "b", walkover: false };
}
