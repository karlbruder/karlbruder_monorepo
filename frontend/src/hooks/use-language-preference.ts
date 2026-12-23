import { localeFor, type AppLanguage } from "@/lib/i18n";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { readPreference, savePreference } from "@/utils/browser-preferences";

const storageKey = "registrationLanguage";
function validLanguage(value: string | null): value is AppLanguage {
  return value === "pt" || value === "en";
}

export function initialLanguage(): AppLanguage {
  const query = new URLSearchParams(window.location.search).get("lang");
  if (validLanguage(query)) return query;
  const saved = readPreference(storageKey);
  return validLanguage(saved) ? saved : "pt";
}

export function useLanguagePreference() {
  const { i18n } = useTranslation();
  const language: AppLanguage = i18n.resolvedLanguage === "en" ? "en" : "pt";
  const locale = localeFor(language);

  useEffect(() => {
    savePreference(storageKey, language);
    document.documentElement.lang = locale;
  }, [language, locale]);

  const changeLanguage = (next: AppLanguage) => {
    const url = new URL(window.location.href);
    url.searchParams.set("lang", next);
    window.history.replaceState(window.history.state, "", url);
    void i18n.changeLanguage(next);
  };

  return { language, locale, changeLanguage };
}
