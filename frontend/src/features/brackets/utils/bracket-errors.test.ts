import { describe, expect, it } from "vitest";
import { BracketRequestError } from "@/features/brackets/api/bracket";
import { bracketErrorKey } from "@/features/brackets/utils/bracket-errors";
import { bracketErrorKeys } from "@/features/brackets/utils/bracket-error-keys";
import { i18n } from "@/lib/i18n";

describe("bracket error localization", () => {
  it("maps recognized identifiers to Portuguese and English", () => {
    const error = new BracketRequestError("Match not found.", 409);
    expect(bracketErrorKey(error)).toBe("matchNotFound");
    expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "pt" })).toBe("Luta não encontrada.");
    expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "en" })).toBe("Match not found.");
  });

  it("translates the locked card time rejection in both languages", () => {
    const key = bracketErrorKey(new BracketRequestError("The result is confirmed. Reopen the match before changing a penalty time.", 409));
    expect(i18n.t(key, { ns: "bracketErrors", lng: "en" })).toBe("The result is confirmed. Reopen the match before changing a penalty time.");
    expect(i18n.t(key, { ns: "bracketErrors", lng: "pt" })).toBe("O resultado está confirmado. Reabra a luta antes de alterar o horário de uma penalidade.");
  });

  it("maps each known server identifier to its localized resource", () => {
    for (const [code, key] of Object.entries(bracketErrorKeys)) {
      const error = new BracketRequestError(code, 409);
      expect(bracketErrorKey(error)).toBe(key);
      expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "en" })).toBe(
        i18n.t(key, { ns: "bracketErrors", lng: "en" }),
      );
      expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "pt" })).toBe(
        i18n.t(key, { ns: "bracketErrors", lng: "pt" }),
      );
    }
  });

  it("keeps pairing authorization distinct", () => {
    const error = new BracketRequestError("PAIRING_AUTHORIZATION_REQUIRED", 409);
    expect(bracketErrorKey(error)).toBe("pairingAuthorizationRequired");
    expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "en" })).toMatch(/authorize/);
    expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "pt" })).toMatch(/autorize/);
  });

  it("never displays unrecognized server details", () => {
    const error = new BracketRequestError("sensitive server detail", 500);
    expect(bracketErrorKey(error)).toBe("unknown");
    expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "en" })).toBe("Could not complete the operation. Please try again.");
    expect(i18n.t(bracketErrorKey(error), { ns: "bracketErrors", lng: "pt" })).toBe("Não foi possível concluir a operação. Tente novamente.");
  });
});
