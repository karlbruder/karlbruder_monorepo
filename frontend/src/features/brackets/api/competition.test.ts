import { afterEach, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api-client";
import { CompetitionRequestError, getCompetition, isPairingAuthorizationRequired, mutateCompetition } from "@/features/brackets/api/competition";
import { competitionErrorMessage } from "@/features/brackets/utils/competition-errors";

vi.mock("@/lib/api-client", () => ({ apiFetch: vi.fn() }));
afterEach(() => vi.resetAllMocks());

it("maps backend errors without exposing unrecognized diagnostic text", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ detail: "unexpected private detail" }), { status: 409 }));
  const error = await getCompetition(1, "longsword").catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(CompetitionRequestError);
  expect(competitionErrorMessage(error, true)).toBe("Could not complete the operation. Please try again.");
  expect(competitionErrorMessage(error, false)).toBe("Não foi possível concluir a operação. Tente novamente.");
});

it("preserves pairing authorization without showing the backend message", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ detail: { code: "PAIRING_AUTHORIZATION_REQUIRED", message: "private detail" } }), { status: 409 }));
  const error = await mutateCompetition(1, "longsword", "staff", { action: "generate_round" }).catch((caught: unknown) => caught);
  expect(isPairingAuthorizationRequired(error)).toBe(true);
  expect(competitionErrorMessage(error, true)).toContain("authorize");
  expect(competitionErrorMessage(error, true)).not.toContain("private detail");
});

it("uses a safe fallback for validation error arrays", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ detail: [{ msg: "private invalid input" }] }), { status: 422 }));
  const error = await getCompetition(1, "longsword").catch((caught: unknown) => caught);
  expect(competitionErrorMessage(error, true)).not.toContain("private invalid input");
});
