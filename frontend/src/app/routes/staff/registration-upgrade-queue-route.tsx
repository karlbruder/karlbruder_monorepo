import { PageHeader } from "@/components/page-header";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { RegistrationUpgradeQueue } from "@/features/tournament/staff/components/registration-upgrade-queue";
import { useTranslation } from "react-i18next";

export function RegistrationUpgradeQueueRoute() {
  const { session } = useAuthSession();
  const { t } = useTranslation("staffNavigation");
  const { t: tNavigation } = useTranslation("navigation");
  return <section><PageHeader eyebrow={tNavigation("administration")} title={t("changeRequests")} />
    {session && <RegistrationUpgradeQueue userId={session.user.id} />}
  </section>;
}
