import { afterEach, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api-client";
import { getBracket } from "@/features/brackets/api/bracket";
import { generateRound, generateTieBreaks, invalidatePhase, resolveTieBreak, setRoundCount } from "@/features/brackets/staff/api/bracket";
import type { MatchResult, MatchVideo } from "@/features/brackets/staff/api/schemas";
import { saveMatchResult, saveMatchVideo } from "@/features/brackets/staff/api/matches";
import { getRegistrations, setCompetitorActive } from "@/features/brackets/staff/api/competitors";
import { createOutsidePenalty, deletePenalty, updatePenalty } from "@/features/brackets/staff/api/penalties";
import { BracketRequestError } from "@/features/brackets/api/request";
import { isPairingAuthorizationRequired } from "@/features/brackets/staff/api/request";
import { closeRound, editPairings } from "@/features/brackets/staff/api/rounds";
import { bracketErrorKey } from "@/features/brackets/utils/bracket-errors";
import { i18n } from "@/lib/i18n";

vi.mock("@/lib/api-client", () => ({ apiFetch: vi.fn() }));
afterEach(() => vi.resetAllMocks());

it("filters bracket registrations by the encoded discipline", async () => {
  vi.mocked(apiFetch).mockImplementation(async () => new Response("[]", { status: 200 }));

  await getRegistrations(1, "staff", undefined, "sword & buckler");
  expect(apiFetch).toHaveBeenLastCalledWith(
    "/staff/tournaments/1/competitor-candidates?discipline=sword%20%26%20buckler",
    expect.anything(),
    expect.objectContaining({ expectedAccountId: "staff" }),
  );

  await getRegistrations(1, "staff");
  expect(apiFetch).toHaveBeenLastCalledWith(
    "/staff/tournaments/1/competitor-candidates",
    expect.anything(),
    expect.objectContaining({ expectedAccountId: "staff" }),
  );
});

it("maps backend errors without exposing unrecognized diagnostic text", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ detail: "unexpected private detail" }), { status: 409 }));
  const error = await getBracket(1, "longsword").catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(BracketRequestError);
  expect(bracketErrorKey(error)).toBe("unknown");
  expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "en" })).toBe("Could not complete the operation. Please try again.");
  expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "pt" })).toBe("Não foi possível concluir a operação. Tente novamente.");
});

it("preserves pairing authorization without showing the backend message", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ detail: { code: "PAIRING_AUTHORIZATION_REQUIRED", message: "private detail" } }), { status: 409 }));
  const error = await generateRound({ id: 1, discipline: "longsword", account: "staff", revision: 0 }, { allow_rematches: false }).catch((caught: unknown) => caught);
  expect(isPairingAuthorizationRequired(error)).toBe(true);
  expect(bracketErrorKey(error)).toBe("pairingAuthorizationRequired");
  expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "en" })).toContain("authorize");
  expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "en" })).not.toContain("private detail");
});

const scope = { id: 1, discipline: "longsword", account: "staff", revision: 3 };
const bracket = "/staff/tournaments/1/brackets/longsword";
const matchScope = { id: 1, matchId: 5, account: "staff", revision: 3 };
const result: MatchResult = { exchanges: [], outcome: "normal", confirmed: true, video: "", publication_authorized: false };
const video: MatchVideo = { video: "", publication_authorized: false };

it.each([
  ["competitor status", () => setCompetitorActive(scope, 7, false), "/staff/tournaments/1/competitors/7", "PATCH", { active: false }],
  ["round count", () => setRoundCount(scope, null), bracket, "PATCH", { qualification_round_count: null }],
  ["tie-break round", () => generateTieBreaks(scope, { phase: "final_ties" }), `${bracket}/tie-breaks`, "POST", { phase: "final_ties" }],
  ["tie-break placements", () => resolveTieBreak(scope, 6, [2, 1]), "/staff/tournaments/1/tie-breaks/6/resolve", "POST", { competitor_ids: [2, 1], confirm_resolution: true }],
  ["phase invalidation", () => invalidatePhase(scope, "finals"), `${bracket}/phases/finals/invalidate`, "POST", {}],
  ["pairings", () => editPairings(scope, 4, { pairs: [[1, 2]], bye: null, allow_rematches: false }), "/staff/tournaments/1/rounds/4/edit-pairings", "POST", { pairs: [[1, 2]], bye: null, allow_rematches: false }],
  ["round closing", () => closeRound(scope, 4), "/staff/tournaments/1/rounds/4/close", "POST", {}],
  ["match result", () => saveMatchResult(matchScope, result), "/staff/tournaments/1/matches/5/record-result", "POST", result],
  ["match video", () => saveMatchVideo(matchScope, video), "/staff/tournaments/1/matches/5", "PATCH", video],
  ["outside card", () => createOutsidePenalty(scope, { competitor_id: 9, color: "black" }), `${bracket}/penalties`, "POST", { competitor_id: 9, color: "black" }],
  ["card edit", () => updatePenalty(scope, 8, { deduction: 1 }), "/staff/tournaments/1/penalties/8", "PATCH", { deduction: 1 }],
  ["card removal", () => deletePenalty(scope, 8), "/staff/tournaments/1/penalties/8", "DELETE", {}],
] as const)("sends the %s to its resource with the current revision", async (_name, send, url, method, body) => {
  vi.mocked(apiFetch).mockResolvedValue(new Response("{}", { status: 200 }));
  await send();
  expect(apiFetch).toHaveBeenLastCalledWith(url, expect.objectContaining({ method, body: JSON.stringify({ ...body, revision: 3 }) }), expect.objectContaining({ expectedAccountId: "staff" }));
});

it("uses a safe fallback for validation error arrays", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ detail: [{ msg: "private invalid input" }] }), { status: 422 }));
  const error = await getBracket(1, "longsword").catch((caught: unknown) => caught);
  expect(bracketErrorKey(error)).toBe("unknown");
  expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "en" })).not.toContain("private invalid input");
});
