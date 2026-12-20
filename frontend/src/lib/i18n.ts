import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import { commonTranslations } from "@/locales/common";
import { applicationTranslations } from "@/locales/application";
import { competitionTranslations } from "@/locales/competition";
import { competitionErrors } from "@/locales/competition-errors";
import { productTranslations } from "@/locales/products";
import { messagingTranslations } from "@/locales/messaging";

export type AppLanguage = "pt" | "en";
export type TranslationKey = keyof typeof commonTranslations.en;


export const i18n = createInstance();
void i18n.use(initReactI18next).init({
  lng: "pt",
  fallbackLng: "pt",
  supportedLngs: ["pt", "en"],
  defaultNS: "common",
  resources: {
    pt: { common: commonTranslations.pt, competition: competitionTranslations.pt, competitionErrors: competitionErrors.pt, products: productTranslations.pt, messaging: messagingTranslations.pt, ...applicationTranslations.pt },
    en: { common: commonTranslations.en, competition: competitionTranslations.en, competitionErrors: competitionErrors.en, products: productTranslations.en, messaging: messagingTranslations.en, ...applicationTranslations.en },
  },
  interpolation: { escapeValue: false },
  initAsync: false,
});
