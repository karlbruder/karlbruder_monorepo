import { expect, it } from "vitest";
import type { Penalty } from "@/features/brackets/api/competition";
import {
  competitorCardSummary,
  penaltiesForRounds,
  netMatchScore,
  yellowDeduction,
} from "@/features/brackets/utils/penalty-effects";

const penalties: Penalty[] = [
  { id: 1, competitor_id: 10, match_id: 1, phase_id: null, color: "yellow", deduction: 3 },
  { id: 2, competitor_id: 10, match_id: 1, phase_id: null, color: "yellow", deduction: 3 },
  { id: 3, competitor_id: 10, match_id: 1, phase_id: null, color: "yellow", deduction: 3 },
  { id: 4, competitor_id: 20, match_id: 1, phase_id: null, color: "red", deduction: 2 },
  { id: 5, competitor_id: 10, match_id: null, phase_id: 7, color: "red", deduction: 2 },
];

it("accumulates three yellow deductions of three points", () => {
  expect(yellowDeduction(penalties, 1, 10)).toBe(9);
  expect(netMatchScore(
    [{ side: "a", kind: "head" }, { side: "a", kind: "head" }, { side: "a", kind: "torso" }],
    "a",
    { limbs: 1, torso: 2, head: 3 },
    3,
    9,
  )).toBe(-1);
});

it("counts cards and deductions for one athlete", () => {
  expect(competitorCardSummary(penalties, 10)).toEqual({
    warning: 0,
    yellow: 3,
    yellowDeduction: 9,
    red: 1,
    redDeduction: 2,
    black: 0,
  });
});

it("keeps only a phase's own cards and every black card in its table", () => {
  const card = (id: number, color: "yellow" | "red" | "black", match_id: number | null, phase_id: number | null) =>
    ({ id, competitor_id: 1, color, match_id, phase_id, deduction: color === "black" ? null : 1 });
  const cards = [card(1, "yellow", 10, null), card(2, "yellow", 20, null), card(3, "red", null, 2), card(4, "red", null, 1), card(5, "black", null, null)];
  expect(penaltiesForRounds(cards, [{ matches: [{ id: 20 }] }], 2).map(item => item.id)).toEqual([2, 3, 5]);
});
