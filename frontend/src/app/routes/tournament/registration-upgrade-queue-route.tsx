import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { RegistrationUpgradeQueue } from "@/features/tournament/components/registration-upgrade-queue";
import { useLanguage } from "@/hooks/use-language";

export function RegistrationUpgradeQueueRoute() {
  const { session } = useAuthSession();
  const { language } = useLanguage();
  return <section><h1>{language === "en" ? "Registration change requests" : "Solicitações de alteração"}</h1>
    {session && <RegistrationUpgradeQueue userId={session.user.id} language={language} />}
  </section>;
}
