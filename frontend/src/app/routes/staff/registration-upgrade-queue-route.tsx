import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { RegistrationUpgradeQueue } from "@/features/tournament/staff/components/registration-upgrade-queue";
import { useTranslation } from "react-i18next";

export function RegistrationUpgradeQueueRoute() {
  const { session } = useAuthSession();
  const { t } = useTranslation("staffNavigation");
  return <section><h1>{t("changeRequests")}</h1>
    {session && <RegistrationUpgradeQueue userId={session.user.id} />}
  </section>;
}
