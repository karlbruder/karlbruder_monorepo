import { expect, it } from "vitest";
import { matchResult } from "@/features/brackets/utils/match-result";
import type { Penalty } from "@/features/brackets/api/competition";

const match = {
  id: 1,
  a: 10,
  b: 20,
  confirmed: true,
  outcome: "normal",
  score_a: 8,
  score_b: 5,
};

it("awards a walkover to the remaining athlete", () => {
  expect(matchResult({ ...match, outcome: "a_walkover", score_a: 0, score_b: 0 })).toEqual({
    kind: "win",
    side: "b",
    walkover: true,
    imposed: true,
  });
});

it("lets a red card decide the match even when the offender is leading", () => {
  const penalties: Penalty[] = [{
    id: 3, competitor_id: 10, match_id: 1, phase_id: null, color: "red", deduction: 3,
  }];
  expect(matchResult(match, penalties)).toEqual({
    kind: "win",
    side: "b",
    walkover: false,
    imposed: true,
  });
});

it("keeps a score win when no interrupting card is present", () => {
  expect(matchResult(match, [])).toEqual({
    kind: "win",
    side: "a",
    walkover: false,
    imposed: false,
  });
});
