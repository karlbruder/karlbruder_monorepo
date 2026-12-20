import { describe, expect, it } from "vitest";
import { CompetitionRequestError } from "@/features/brackets/api/competition";
import { competitionErrorMessage } from "@/features/brackets/utils/competition-errors";
import { competitionErrorKeys } from "@/features/brackets/utils/competition-error-keys";
import { competitionErrors } from "@/locales/competition-errors";

describe("competition error localization", () => {
  it("maps recognized identifiers to Portuguese and English", () => {
    const error = new CompetitionRequestError("Match not found.", 409);
    expect(competitionErrorMessage(error, false)).toBe("Luta não encontrada.");
    expect(competitionErrorMessage(error, true)).toBe("Match not found.");
  });

  it("maps each known server identifier to its localized resource", () => {
    for (const [code, key] of Object.entries(competitionErrorKeys)) {
      const error = new CompetitionRequestError(code, 409);
      expect(competitionErrorMessage(error, true)).toBe(code);
      expect(competitionErrorMessage(error, false)).toBe(competitionErrors.pt[key]);
    }
  });

  it("keeps pairing authorization distinct", () => {
    const error = new CompetitionRequestError("PAIRING_AUTHORIZATION_REQUIRED", 409);
    expect(competitionErrorMessage(error, true)).toMatch(/authorize/);
    expect(competitionErrorMessage(error, false)).toMatch(/autorize/);
  });

  it("never displays unrecognized server details", () => {
    const error = new CompetitionRequestError("sensitive server detail", 500);
    expect(competitionErrorMessage(error, true)).toBe("Could not complete the operation. Please try again.");
    expect(competitionErrorMessage(error, false)).toBe("Não foi possível concluir a operação. Tente novamente.");
  });
});
