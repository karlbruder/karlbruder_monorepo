import { describe, expect, it } from "vitest";
import { i18n } from "@/lib/i18n";
import { StaffTournamentError } from "@/features/tournament/staff/api/staff-tournaments";
import { saveErrorMessage } from "@/features/tournament/staff/utils/staff-tournament-save";

describe("tournament save errors", () => {
  it.each([
    ["pt", "O torneio está finalizado e não pode mais ser editado."],
    ["en", "The tournament is finished and can no longer be edited."],
  ])("explains a finished tournament in %s", (language, expected) => {
    const error = new StaffTournamentError(409, "server wording", "TOURNAMENT_FINISHED");
    expect(saveErrorMessage(error, i18n.getFixedT(language, "staffTournament"))).toBe(expected);
  });

  it("does not guess the cause of an unknown conflict", () => {
    const error = new StaffTournamentError(409, "unknown conflict");
    expect(saveErrorMessage(error, i18n.getFixedT("pt", "staffTournament")))
      .toBe("Não foi possível salvar o torneio devido a um conflito.");
  });
});
