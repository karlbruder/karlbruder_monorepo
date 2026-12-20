import { legacyEnglish } from "@/locales/legacy";
import { translateLegacy } from "@/lib/i18n";

export type AppLanguage = "pt" | "en";
export type AppCopyKey = keyof typeof legacyEnglish;

export function appCopy(language: AppLanguage, key: AppCopyKey): string {
  return translateLegacy(language, key);
}
