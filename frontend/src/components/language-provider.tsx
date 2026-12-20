import { useEffect, useState, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { LanguageContext } from "@/hooks/use-language";
import { useLanguagePreference } from "@/hooks/use-language-preference";
import { createAppI18n } from "@/lib/i18n";

export function LanguageProvider({ children }: { children: ReactNode }) {
  const language = useLanguagePreference();
  const [i18n] = useState(() => createAppI18n(language.language));
  useEffect(() => { void i18n.changeLanguage(language.language); }, [i18n, language.language]);
  return <LanguageContext value={language}><I18nextProvider i18n={i18n}>{children}</I18nextProvider></LanguageContext>;
}
