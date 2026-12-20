import { type AppLocale } from "@/lib/i18n";

export function formatRefundAmount(amount: string, locale: AppLocale) {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(Number(amount));
}

export function formatRefundDeadline(dueOn: string, locale: AppLocale) {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(`${dueOn}T00:00:00Z`));
}

export function formatRefundTime(instant: string, locale: AppLocale) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "short", timeStyle: "medium", timeZone: "Etc/GMT+3",
  }).format(new Date(instant));
}
