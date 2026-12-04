import type { OwnerRegistration } from "@/features/tournament/api/tournaments";
import type { AppLanguage } from "@/utils/app-copy";

export const cents = (amount: string | number) => Math.round(Number(amount) * 100);

export function registrationDiscount(registration: OwnerRegistration) {
  return (registration.upgrade_history ?? []).reduce((total, event) => total + cents(event.discount_increment), 0);
}

export function formatRegistrationMoney(amountInCents: number, language: AppLanguage) {
  return new Intl.NumberFormat(language === "en" ? "en-US" : "pt-BR", { style: "currency", currency: "BRL" }).format(amountInCents / 100);
}
