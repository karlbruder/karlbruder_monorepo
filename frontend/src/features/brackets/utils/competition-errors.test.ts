import { describe, expect, it } from "vitest";
import { CompetitionRequestError } from "@/features/brackets/api/competition";
import { competitionErrorKey } from "@/features/brackets/utils/competition-errors";
import { competitionErrorKeys } from "@/features/brackets/utils/competition-error-keys";
import { i18n } from "@/lib/i18n";

describe("competition error localization", () => {
  it("maps recognized identifiers to Portuguese and English", () => {
    const error = new CompetitionRequestError("Match not found.", 409);
    expect(competitionErrorKey(error)).toBe("matchNotFound");
    expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "pt" })).toBe("Luta não encontrada.");
    expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "en" })).toBe("Match not found.");
  });

  it("translates the locked card time rejection in both languages", () => {
    const key = competitionErrorKey(new CompetitionRequestError("The result is confirmed. Reopen the match before changing a penalty time.", 409));
    expect(i18n.t(key, { ns: "competitionErrors", lng: "en" })).toBe("The result is confirmed. Reopen the match before changing a penalty time.");
    expect(i18n.t(key, { ns: "competitionErrors", lng: "pt" })).toBe("O resultado está confirmado. Reabra a luta antes de alterar o horário de uma penalidade.");
  });

  it("maps each known server identifier to its localized resource", () => {
    for (const [code, key] of Object.entries(competitionErrorKeys)) {
      const error = new CompetitionRequestError(code, 409);
      expect(competitionErrorKey(error)).toBe(key);
      expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "en" })).toBe(
        i18n.t(key, { ns: "competitionErrors", lng: "en" }),
      );
      expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "pt" })).toBe(
        i18n.t(key, { ns: "competitionErrors", lng: "pt" }),
      );
    }
  });

  it("keeps pairing authorization distinct", () => {
    const error = new CompetitionRequestError("PAIRING_AUTHORIZATION_REQUIRED", 409);
    expect(competitionErrorKey(error)).toBe("pairingAuthorizationRequired");
    expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "en" })).toMatch(/authorize/);
    expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "pt" })).toMatch(/autorize/);
  });

  it("never displays unrecognized server details", () => {
    const error = new CompetitionRequestError("sensitive server detail", 500);
    expect(competitionErrorKey(error)).toBe("unknown");
    expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "en" })).toBe("Could not complete the operation. Please try again.");
    expect(i18n.t(competitionErrorKey(error), { ns: "competitionErrors", lng: "pt" })).toBe("Não foi possível concluir a operação. Tente novamente.");
  });
});
