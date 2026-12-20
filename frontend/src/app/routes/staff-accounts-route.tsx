import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { StaffAccountPanel } from "@/features/staff-accounts/components/staff-account-panel";

export function StaffAccountsRoute() {
  const { session } = useAuthSession();
  if (!session) return null;
  return (
    <StaffAccountPanel
      actorId={session.user.id}
    />
  );
}
