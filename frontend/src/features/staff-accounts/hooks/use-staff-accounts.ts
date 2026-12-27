import { captureSessionScope } from "@/lib/session-scope";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listStaffAccounts, staffAccountsKey, updateStaffAccountRole } from "@/features/staff-accounts/api/staff-accounts";
import type { ApplicationRole, StaffAccount } from "@/features/staff-accounts/api/schemas";

export function useStaffAccounts(actorId: string) {
  return useQuery({
    queryKey: staffAccountsKey(actorId),
    queryFn: ({ signal }) => listStaffAccounts(actorId, signal),
  });
}

export function useUpdateStaffAccountRole(actorId: string, accountId: string) {
  const client = useQueryClient();
  const queryKey = staffAccountsKey(actorId);
  return useMutation({
    onMutate: () => captureSessionScope(),
    mutationFn: (role: ApplicationRole) => updateStaffAccountRole(actorId, accountId, role),
    onSuccess: async (updated, _role, scope) => {
      if (!scope.isCurrent()) return;
      await client.cancelQueries({ queryKey });
      if (!scope.isCurrent()) return;
      client.setQueryData<StaffAccount[]>(queryKey, (accounts) =>
        accounts?.map((account) => account.id === updated.id ? updated : account),
      );
      await client.invalidateQueries({ queryKey });
    },
  });
}
