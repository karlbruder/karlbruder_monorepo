import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { RegistrationUpgradeQueue } from "@/features/tournament/components/registration-upgrade-queue";
import { useLanguage } from "@/hooks/use-language";
import { useTranslation } from "react-i18next";

export function RegistrationUpgradeQueueRoute() {
  const { session } = useAuthSession();
  const { language } = useLanguage();
  const { t } = useTranslation("staffNavigation", { lng: language });
  return <section><h1>{t("changeRequests")}</h1>
    {session && <RegistrationUpgradeQueue userId={session.user.id} language={language} />}
  </section>;
}
