import { useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { Waitlist } from "@/features/tournament/staff/components/waitlist";

export function StaffWaitlistRoute() {
  const { tournamentId = "" } = useParams();
  const { session } = useAuthSession();
  return <Waitlist userId={session!.user.id} tournamentId={tournamentId} />;
}
