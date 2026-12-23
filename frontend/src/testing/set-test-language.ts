import { i18n } from "@/lib/i18n";
import type { AppLanguage } from "@/lib/i18n";

export async function setTestLanguage(language: AppLanguage) {
  await i18n.changeLanguage(language);
}
