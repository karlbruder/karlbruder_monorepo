import { PageHeader } from "@/components/page-header";
import { useTranslation } from "react-i18next";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { RegistrationRefundQueue } from "@/features/tournament/staff/components/registration-refund-queue";

export function RegistrationRefundRoute() {
  const { session } = useAuthSession();
  const { t } = useTranslation("common");
  const { t: tNavigation } = useTranslation("navigation");
  return <section>
    <PageHeader eyebrow={tNavigation("administration")} title={t("outstandingRefunds")} />
    {session && <RegistrationRefundQueue userId={session.user.id} />}
  </section>;
}
