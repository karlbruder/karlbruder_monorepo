import type { AthletePaymentStatus } from "@/features/tournament/api/tournaments";

export const paymentLabels: Record<AthletePaymentStatus, { pt: string; en: string }> = {
  awaiting_payment: { pt: "Aguardando pagamento", en: "Awaiting payment" },
  awaiting_payment_confirmation: { pt: "Em análise", en: "Under review" },
  proof_rejected: { pt: "Novo comprovante necessário", en: "New proof needed" },
  confirmed: { pt: "Pagamento confirmado", en: "Payment confirmed" },
  awaiting_refund: { pt: "Reembolso pendente", en: "Refund pending" },
  refunded: { pt: "Reembolsado", en: "Refunded" },
};
