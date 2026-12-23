import { type AppLocale } from "@/lib/i18n";

export function formatRegistrationMoney(amountInCents: number, locale: AppLocale) {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(amountInCents / 100);
}
