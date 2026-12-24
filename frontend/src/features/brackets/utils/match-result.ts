import type { Match, Penalty } from "@/features/brackets/api/competition";
import { interruptingCompetitorIds } from "@/features/brackets/utils/penalty-effects";

type MatchResult =
  | { kind: "win"; side: "a" | "b"; walkover: boolean; imposed: boolean }
  | { kind: "draw" }
  | { kind: "absent" };

// Use the same outcome precedence as the backend ranking.
export function matchResult(
  match: Pick<Match, "id" | "a" | "b" | "confirmed" | "outcome" | "score_a" | "score_b">,
  penalties?: Penalty[],
): MatchResult | null {
  if (!match.confirmed) return null;
  if (match.outcome === "both_absent") return { kind: "absent" };
  if (match.outcome === "a_absent" || match.outcome === "a_walkover") {
    return { kind: "win", side: "b", walkover: true, imposed: match.outcome === "a_walkover" };
  }
  if (match.outcome === "b_absent" || match.outcome === "b_walkover") {
    return { kind: "win", side: "a", walkover: true, imposed: match.outcome === "b_walkover" };
  }
  if (match.outcome !== "normal") return null;
  const interrupted = interruptingCompetitorIds(penalties, match);
  if (interrupted.size === 1) {
    const offender = [...interrupted][0];
    return { kind: "win", side: offender === match.a ? "b" : "a", walkover: false, imposed: true };
  }
  if (match.score_a === match.score_b) return { kind: "draw" };
  return { kind: "win", side: match.score_a > match.score_b ? "a" : "b", walkover: false, imposed: false };
}
