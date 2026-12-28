import { useQuery } from "@tanstack/react-query";
import { getPaymentReview, listPendingPaymentProofs } from "@/features/tournament/staff/api/payment-reviews";

export function usePaymentReviewQueue(userId: string, filter: string, offset: number) {
  return useQuery({
    queryKey: ["payment-reviews", userId, "queue", filter, offset],
    queryFn: ({ signal }) => listPendingPaymentProofs(userId, filter, offset, signal),
  });
}

export function usePaymentReview(userId: string, number: string, documentId?: number) {
  return useQuery({
    queryKey: ["payment-reviews", userId, "detail", number, documentId],
    queryFn: ({ signal }) => getPaymentReview(userId, number, signal, documentId),
  });
}
