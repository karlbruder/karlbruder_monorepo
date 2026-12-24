import type { Match, Penalty, Phase } from "@/features/brackets/api/competition";

const INTERRUPTING_COLORS = new Set(["red", "black"]);

export function matchPenalties(penalties: Penalty[] | undefined, matchId: number) {
  return (penalties ?? []).filter(penalty => penalty.match_id === matchId);
}

export function yellowDeduction(penalties: Penalty[] | undefined, matchId: number, competitorId: number) {
  return matchPenalties(penalties, matchId)
    .filter(penalty => penalty.color === "yellow" && penalty.competitor_id === competitorId)
    .reduce((total, penalty) => total + (penalty.deduction ?? 0), 0);
}

export function redDeductionForMatch(penalties: Penalty[] | undefined, matchId: number, competitorId: number) {
  return matchPenalties(penalties, matchId)
    .filter(penalty => penalty.color === "red" && penalty.competitor_id === competitorId)
    .reduce((total, penalty) => total + (penalty.deduction ?? 0), 0);
}

export function outsideRedDeduction(
  penalties: Penalty[] | undefined,
  phaseIds: Partial<Record<Phase, number>> | undefined,
  phase: Phase,
  competitorId: number,
) {
  const phaseId = phaseIds?.[phase];
  if (phaseId == null) return 0;
  return (penalties ?? [])
    .filter(penalty =>
      penalty.color === "red"
      && penalty.competitor_id === competitorId
      && penalty.match_id == null
      && penalty.phase_id === phaseId,
    )
    .reduce((total, penalty) => total + (penalty.deduction ?? 0), 0);
}

export function interruptingCompetitorIds(penalties: Penalty[] | undefined, match: Pick<Match, "id" | "a" | "b">) {
  return new Set(
    matchPenalties(penalties, match.id)
      .filter(penalty => INTERRUPTING_COLORS.has(penalty.color) && (penalty.competitor_id === match.a || penalty.competitor_id === match.b))
      .map(penalty => penalty.competitor_id),
  );
}

export function netMatchScore(
  exchanges: { side: string; kind: string }[],
  side: "a" | "b",
  points: { limbs: number; torso: number; head: number },
  controlPoints: number,
  yellowDeductionPoints: number,
) {
  const gross = exchanges
    .filter(exchange => exchange.side === side)
    .reduce((total, exchange) => {
      if (exchange.kind === "none" || exchange.kind === "inconclusive") return total;
      if (exchange.kind === "control") return total + controlPoints;
      if (exchange.kind === "limbs" || exchange.kind === "torso" || exchange.kind === "head") {
        return total + points[exchange.kind];
      }
      return total;
    }, 0);
  return gross - yellowDeductionPoints;
}

export type CardSummary = {
  warning: number;
  yellow: number;
  yellowDeduction: number;
  red: number;
  redDeduction: number;
  black: number;
};

export function competitorCardSummary(penalties: Penalty[] | undefined, competitorId: number): CardSummary {
  const relevant = (penalties ?? []).filter(penalty => penalty.competitor_id === competitorId);
  return {
    warning: relevant.filter(penalty => penalty.color === "warning").length,
    yellow: relevant.filter(penalty => penalty.color === "yellow").length,
    yellowDeduction: relevant
      .filter(penalty => penalty.color === "yellow")
      .reduce((total, penalty) => total + (penalty.deduction ?? 0), 0),
    red: relevant.filter(penalty => penalty.color === "red").length,
    redDeduction: relevant
      .filter(penalty => penalty.color === "red")
      .reduce((total, penalty) => total + (penalty.deduction ?? 0), 0),
    black: relevant.filter(penalty => penalty.color === "black").length,
  };
}

/** Cards that count in one table: its matches, its outside red cards and every black card. */
export function penaltiesForRounds(
  penalties: Penalty[] | undefined,
  rounds: { matches: { id: number }[] }[],
  phaseId?: number,
) {
  const matchIds = new Set(rounds.flatMap(round => round.matches.map(match => match.id)));
  return (penalties ?? []).filter(penalty =>
    penalty.color === "black"
    || (penalty.match_id != null ? matchIds.has(penalty.match_id) : phaseId != null && penalty.phase_id === phaseId),
  );
}

export function phaseKindForId(
  phaseIds: Partial<Record<Phase, number>> | undefined,
  phaseId: number | null,
): Phase | null {
  if (phaseId == null || !phaseIds) return null;
  const match = (Object.entries(phaseIds) as [Phase, number][]).find(([, id]) => id === phaseId);
  return match?.[0] ?? null;
}
