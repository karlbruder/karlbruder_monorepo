import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { captureSessionScope } from "@/lib/session-scope";
import { additionalTournamentDocumentsKey } from "@/features/tournament/hooks/use-additional-tournament-documents";
import {
  getStaffPolicyDocuments,
  manageTournamentDocument,
  publishStaffTournamentDocument,
  type StaffPolicyDocument,
  type StaffPolicyDocuments,
} from "@/features/tournament/api/staff-tournaments";
import type { AdditionalTournamentDocument, DocumentPurpose } from "@/features/tournament/api/tournament-event";
function policyDocumentsKey(userId: string, tournamentId: number) {
  return ["staff-policy-documents", userId, tournamentId];
}

export function useStaffPolicyDocuments(userId: string, tournamentId: number) {
  return useQuery({
    queryKey: policyDocumentsKey(userId, tournamentId),
    queryFn: ({ signal }) => getStaffPolicyDocuments(userId, tournamentId, signal),
  });
}

export function usePublishTournamentDocument(userId: string, tournamentId: number, purpose?: DocumentPurpose) {
  const client = useQueryClient();
  return useMutation({
    onMutate: () => captureSessionScope(),
    mutationFn: ({ file, title }: { file: File; title?: string }) =>
      publishStaffTournamentDocument(userId, tournamentId, file, title, purpose),
    onSuccess: async (result, _variables, scope) => {
      if (!scope.isCurrent()) return;
      if (result.purpose) {
        const queryKey = policyDocumentsKey(userId, tournamentId);
        await client.cancelQueries({ queryKey });
        if (!scope.isCurrent()) return;
        const purpose = result.purpose;
        client.setQueryData<StaffPolicyDocuments>(queryKey, (current) => ({ ...current, [purpose]: result.document as StaffPolicyDocument }));
        void client.invalidateQueries({ queryKey: ["tournaments"], refetchType: "none" });
        void client.invalidateQueries({ queryKey: ["competition-cover"] });
      } else {
        const queryKey = additionalTournamentDocumentsKey(userId, tournamentId);
        await client.cancelQueries({ queryKey });
        if (!scope.isCurrent()) return;
        client.setQueryData<AdditionalTournamentDocument[]>(queryKey, (current) => [
          ...(current ?? []).filter(document => document.id !== result.document.id), result.document as AdditionalTournamentDocument,
        ]);
        void client.invalidateQueries({ queryKey });
      }
    },
  });
}

export function useManageTournamentDocument(userId: string, tournamentId: number, documentId: number) {
  const client = useQueryClient();
  return useMutation({
    onMutate: () => captureSessionScope(),
    mutationFn: (action: { action: "rename"; title: string } | { action: "remove" } | { action: "replace"; file: File; purpose?: DocumentPurpose }) =>
      manageTournamentDocument(userId, tournamentId, documentId, action),
    onSuccess: async (_result, _action, scope) => {
      if (!scope.isCurrent()) return;
      await Promise.all([
        client.invalidateQueries({ queryKey: policyDocumentsKey(userId, tournamentId) }),
        client.invalidateQueries({ queryKey: additionalTournamentDocumentsKey(userId, tournamentId) }),
        client.invalidateQueries({ queryKey: ["tournaments"] }),
        client.invalidateQueries({ queryKey: ["competition-cover"] }),
      ]);
    },
  });
}
