import { useTranslation } from "react-i18next";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { RegistrationRefundQueue } from "@/features/tournament/staff/components/registration-refund-queue";

export function RegistrationRefundRoute() {
  const { session } = useAuthSession();
  const { t } = useTranslation("common");
  return <section>
    <h1>{t("outstandingRefunds")}</h1>
    {session && <RegistrationRefundQueue userId={session.user.id} />}
  </section>;
}
