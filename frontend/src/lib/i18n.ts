import { createInstance, type i18n } from "i18next";
import { initReactI18next } from "react-i18next";
import { legacyEnglish } from "@/locales/legacy";
import { applicationTranslations } from "@/locales/application";

const legacyPortuguese = Object.fromEntries(Object.keys(legacyEnglish).map(key => [key, key]));

export function createAppI18n(language: "pt" | "en"): i18n {
  const instance = createInstance();
  void instance.use(initReactI18next).init({
    lng: language,
    fallbackLng: "pt",
    supportedLngs: ["pt", "en"],
    defaultNS: "home",
    resources: {
      pt: { legacy: legacyPortuguese, ...applicationTranslations.pt },
      en: { legacy: legacyEnglish, ...applicationTranslations.en },
    },
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  return instance;
}

const fixedInstance = createAppI18n("pt");
export function translateLegacy(language: "pt" | "en", key: keyof typeof legacyEnglish): string {
  return fixedInstance.t(key, { lng: language, ns: "legacy", keySeparator: false, nsSeparator: false });
}
