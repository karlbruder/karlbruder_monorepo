import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import { commonTranslations } from "@/locales/common";
import { applicationTranslations } from "@/locales/application";
import { competitionTranslations } from "@/locales/competition";
import { competitionErrors } from "@/locales/competition-errors";
import { productTranslations } from "@/locales/products";
import { messagingTranslations } from "@/locales/messaging";
import { registrationTranslations } from "@/locales/registration";
import { staffTournamentTranslations } from "@/locales/staff-tournament";

export type AppLanguage = "pt" | "en";
export type AppLocale = "pt-BR" | "en-US";
export type TranslationKey = keyof typeof commonTranslations.en;

export function localeFor(language: AppLanguage): AppLocale {
  return language === "en" ? "en-US" : "pt-BR";
}

export const i18n = createInstance();
void i18n.use(initReactI18next).init({
  lng: "pt",
  fallbackLng: "pt",
  supportedLngs: ["pt", "en"],
  defaultNS: "common",
  resources: {
    pt: { common: commonTranslations.pt, competition: competitionTranslations.pt, competitionErrors: competitionErrors.pt, products: productTranslations.pt, messaging: messagingTranslations.pt, registration: registrationTranslations.pt, staffTournament: staffTournamentTranslations.pt, ...applicationTranslations.pt },
    en: { common: commonTranslations.en, competition: competitionTranslations.en, competitionErrors: competitionErrors.en, products: productTranslations.en, messaging: messagingTranslations.en, registration: registrationTranslations.en, staffTournament: staffTournamentTranslations.en, ...applicationTranslations.en },
  },
  interpolation: { escapeValue: false },
  initAsync: false,
});
