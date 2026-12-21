import type { AthletePaymentStatus } from "@/features/tournament/api/registrations";
export const paymentLabelKeys: Record<
  AthletePaymentStatus,
  "awaitingPayment" | "underReview" | "newProofNeeded" | "paymentConfirmed" | "refundPending" | "refunded"
> = {
  awaiting_payment: "awaitingPayment",
  awaiting_payment_confirmation: "underReview",
  proof_rejected: "newProofNeeded",
  confirmed: "paymentConfirmed",
  awaiting_refund: "refundPending",
  refunded: "refunded",
};
