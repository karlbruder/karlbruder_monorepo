import { useLayoutEffect, useState, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { LanguageContext } from "@/hooks/use-language";
import { initialLanguage, useLanguagePreference } from "@/hooks/use-language-preference";
import { i18n } from "@/lib/i18n";

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    void i18n.changeLanguage(initialLanguage(), () => setReady(true));
  }, []);
  return <I18nextProvider i18n={i18n}>{ready && <LanguagePreferenceProvider>{children}</LanguagePreferenceProvider>}</I18nextProvider>;
}

function LanguagePreferenceProvider({ children }: { children: ReactNode }) {
  const language = useLanguagePreference();
  return <LanguageContext value={language}>{children}</LanguageContext>;
}
