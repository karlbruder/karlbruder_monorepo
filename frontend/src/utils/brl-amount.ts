import { i18n } from "@/lib/i18n";

/** BRL amounts as staff type them: up to ten integer digits and two decimals, with a dot or comma. */
export function isValidBrlAmount(text: string): boolean {
  return /^\d{1,10}(?:[.,]\d{1,2})?$/.test(text.trim());
}

/** Convert typed text such as "80,5" to the API form "80.5". */
export function normalizeBrlAmount(text: string): string {
  return text.trim().replace(",", ".");
}

export function formatBrlAmount(amount: string | number | null, language: string): string {
  return amount == null ? i18n.t("priceUnavailable", { ns: "common", lng: language })
    : new Intl.NumberFormat(language === "en" ? "en-US" : "pt-BR", { style: "currency", currency: "BRL" }).format(Number(amount));
}
