import { afterEach, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api-client";
import { CompetitionRequestError, createPenalty, deletePenalty, getCompetition, getRegistrations, isPairingAuthorizationRequired, mutateCompetition, updatePenalty } from "@/features/brackets/api/competition";
import { competitionErrorKey } from "@/features/brackets/utils/competition-errors";
import { i18n } from "@/lib/i18n";

vi.mock("@/lib/api-client", () => ({ apiFetch: vi.fn() }));
afterEach(() => vi.resetAllMocks());

it("filters competition registrations by the encoded discipline", async () => {
  vi.mocked(apiFetch).mockImplementation(async () => new Response("[]", { status: 200 }));

  await getRegistrations(1, "staff", undefined, "sword & buckler");
  expect(apiFetch).toHaveBeenLastCalledWith(
    "/staff/tournaments/1/competition-registrations?discipline=sword%20%26%20buckler",
    expect.anything(),
    expect.objectContaining({ expectedAccountId: "staff" }),
  );

  await getRegistrations(1, "staff");
  expect(apiFetch).toHaveBeenLastCalledWith(
    "/staff/tournaments/1/competition-registrations",
    expect.anything(),
    expect.objectContaining({ expectedAccountId: "staff" }),
  );
});

it("maps backend errors without exposing unrecognized diagnostic text", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ detail: "unexpected private detail" }), { status: 409 }));
  const error = await getCompetition(1, "longsword").catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(CompetitionRequestError);
  expect(competitionErrorKey(error)).toBe("unknown");
  expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "en" })).toBe("Could not complete the operation. Please try again.");
  expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "pt" })).toBe("Não foi possível concluir a operação. Tente novamente.");
});

it("preserves pairing authorization without showing the backend message", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ detail: { code: "PAIRING_AUTHORIZATION_REQUIRED", message: "private detail" } }), { status: 409 }));
  const error = await mutateCompetition(1, "longsword", "staff", { action: "generate_round" }).catch((caught: unknown) => caught);
  expect(isPairingAuthorizationRequired(error)).toBe(true);
  expect(competitionErrorKey(error)).toBe("pairingAuthorizationRequired");
  expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "en" })).toContain("authorize");
  expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "en" })).not.toContain("private detail");
});

it("sends penalty create, edit and delete with the current revision", async () => {
  vi.mocked(apiFetch).mockImplementation(async () => new Response(JSON.stringify({ revision: 4 }), { status: 200 }));
  await createPenalty(1, "longsword", "staff", { revision: 3, competitor_id: 9, color: "yellow", deduction: 2, match_id: 5 });
  expect(apiFetch).toHaveBeenCalledWith("/staff/tournaments/1/competition/longsword/penalties", expect.objectContaining({ method: "POST" }), expect.objectContaining({ expectedAccountId: "staff" }));
  await updatePenalty(1, "longsword", "staff", 8, { revision: 4, competitor_id: 9, color: "red", deduction: 1, match_id: 5 });
  expect(apiFetch).toHaveBeenLastCalledWith("/staff/tournaments/1/competition/longsword/penalties/8", expect.objectContaining({ method: "PATCH" }), expect.objectContaining({ expectedAccountId: "staff" }));
  await deletePenalty(1, "longsword", "staff", 8, 5);
  expect(apiFetch).toHaveBeenLastCalledWith("/staff/tournaments/1/competition/longsword/penalties/8", expect.objectContaining({ method: "DELETE", body: JSON.stringify({ revision: 5 }) }), expect.objectContaining({ expectedAccountId: "staff" }));
});

it("uses a safe fallback for validation error arrays", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ detail: [{ msg: "private invalid input" }] }), { status: 422 }));
  const error = await getCompetition(1, "longsword").catch((caught: unknown) => caught);
  expect(competitionErrorKey(error)).toBe("unknown");
  expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "en" })).not.toContain("private invalid input");
});
