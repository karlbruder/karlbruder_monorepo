import { type AppLocale } from "@/lib/i18n";
import type { OwnerRegistration } from "@/features/tournament/api/tournaments";

export const cents = (amount: string | number) => Math.round(Number(amount) * 100);

export function registrationDiscount(registration: OwnerRegistration) {
  return (registration.upgrade_history ?? []).reduce((total, event) => total + cents(event.discount_increment), 0);
}

export function formatRegistrationMoney(amountInCents: number, locale: AppLocale) {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(amountInCents / 100);
}
