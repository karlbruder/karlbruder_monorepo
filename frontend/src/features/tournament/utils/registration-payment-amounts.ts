import type { OwnerRegistration } from "@/features/tournament/api/registrations";
export const cents = (amount: string | number) => Math.round(Number(amount) * 100);

export function registrationDiscount(registration: OwnerRegistration) {
  return (registration.upgrade_history ?? []).reduce((total, event) => total + cents(event.discount_increment), 0);
}
