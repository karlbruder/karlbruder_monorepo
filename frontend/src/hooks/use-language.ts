import { createContext, useContext } from "react";
import { useTranslation } from "react-i18next";
import { localeFor, type AppLanguage } from "@/lib/i18n";
import type { useLanguagePreference } from "@/hooks/use-language-preference";

export const LanguageContext = createContext<ReturnType<typeof useLanguagePreference> | null>(null);

export function useLanguage() {
  const languagePreference = useContext(LanguageContext);
  const { i18n } = useTranslation();
  if (languagePreference) return languagePreference;
  const language: AppLanguage = i18n.resolvedLanguage === "en" ? "en" : "pt";
  return {
    language,
    locale: localeFor(language),
    changeLanguage: (next: AppLanguage) => {
      void i18n.changeLanguage(next);
    },
  };
}
