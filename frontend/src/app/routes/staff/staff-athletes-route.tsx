import { useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { StaffAthletesList } from "@/features/tournament/staff/components/staff-athletes-list";
import { StaffRegistrationDetail } from "@/features/tournament/staff/components/staff-registration-detail";
import "@/features/tournament/components/tournament-registration.css";
import "@/features/tournament/staff/components/staff-registration-detail.css";

export function StaffAthletesRoute() {
  const { tournamentId = "", registrationNumber } = useParams();
  const { session } = useAuthSession();
  if (registrationNumber) {
    return <StaffRegistrationDetail user={session!.user} tournamentId={tournamentId} registrationNumber={registrationNumber} />;
  }
  return <StaffAthletesList userId={session!.user.id} tournamentId={tournamentId} />;
}
