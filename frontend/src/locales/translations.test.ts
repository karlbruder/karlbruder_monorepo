import { describe, expect, it } from "vitest";
import { applicationTranslations } from "@/locales/application";
import { bracketErrors } from "@/locales/bracket-errors";
import { productTranslations } from "@/locales/products";
import { bracketTranslations } from "@/locales/bracket";
import { commonTranslations } from "@/locales/common";
import { registrationTranslations } from "@/locales/registration";
import { staffTournamentTranslations } from "@/locales/staff-tournament";
import { i18n } from "@/lib/i18n";

describe("translation catalogs", () => {
  it("uses shared copy when a translation has no namespace", () => {
    expect(i18n.t("retry", { lng: "en" })).toBe("Try again");
    expect(i18n.t("retry", { lng: "pt" })).toBe("Tentar novamente");
  });

  it("provides the same application and bracket error keys in both languages", () => {
    expect(Object.keys(applicationTranslations.en).sort()).toEqual(Object.keys(applicationTranslations.pt).sort());
    for (const namespace of Object.keys(applicationTranslations.en) as Array<keyof typeof applicationTranslations.en>) {
      expect(Object.keys(applicationTranslations.en[namespace]).sort()).toEqual(Object.keys(applicationTranslations.pt[namespace]).sort());
    }
    expect(Object.keys(bracketErrors.en).sort()).toEqual(Object.keys(bracketErrors.pt).sort());
    expect(Object.keys(productTranslations.en).sort()).toEqual(Object.keys(productTranslations.pt).sort());
    expect(Object.keys(bracketTranslations.en).sort()).toEqual(Object.keys(bracketTranslations.pt).sort());
    expect(Object.keys(commonTranslations.en).sort()).toEqual(Object.keys(commonTranslations.pt).sort());
    expect(Object.keys(registrationTranslations.en).sort()).toEqual(Object.keys(registrationTranslations.pt).sort());
    expect(Object.keys(staffTournamentTranslations.en).sort()).toEqual(Object.keys(staffTournamentTranslations.pt).sort());
    for (const key of Object.keys(bracketTranslations.en)) {
      expect(key).toMatch(/^[a-z][a-zA-Z0-9]*(?:_(?:zero|one|two|few|many|other))?$/);
    }
    for (const key of Object.keys(bracketErrors.en)) {
      expect(key).toMatch(/^[a-z][a-zA-Z0-9]*$/);
    }
    for (const key of Object.keys(commonTranslations.en)) {
      expect(key).toMatch(/^[a-z][a-zA-Z0-9]*$/);
    }
    for (const key of Object.keys(registrationTranslations.en)) {
      expect(key).toMatch(/^[a-z][a-zA-Z0-9]*$/);
    }
    for (const key of Object.keys(staffTournamentTranslations.en)) {
      expect(key).toMatch(/^[a-z][a-zA-Z0-9]*$/);
    }
  });

  it("uses camelCase keys and matching namespaces for every language", () => {
    const portuguese = i18n.options.resources?.pt;
    const english = i18n.options.resources?.en;
    expect(portuguese).toBeDefined();
    expect(english).toBeDefined();
    expect(Object.keys(portuguese!).sort()).toEqual(Object.keys(english!).sort());
    for (const [namespace, entries] of Object.entries(portuguese!)) {
      expect(namespace).toMatch(/^[a-z][a-zA-Z0-9]*$/);
      expect(Object.keys(entries).sort()).toEqual(Object.keys(english![namespace]).sort());
      for (const key of Object.keys(entries)) expect(key).toMatch(/^[a-z][a-zA-Z0-9]*(?:_(?:zero|one|two|few|many|other))?$/);
    }
  });
});
