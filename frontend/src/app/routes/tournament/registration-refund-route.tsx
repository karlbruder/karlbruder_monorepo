import { i18n } from "@/lib/i18n";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { RegistrationRefundQueue } from "@/features/tournament/components/registration-refund-queue";
import { useLanguage } from "@/hooks/use-language";

export function RegistrationRefundRoute() {
  const { session } = useAuthSession();
  const { language } = useLanguage();
  return <section>
    <h1>{i18n.t("outstandingRefunds", { lng: language, ns: "common" })}</h1>
    {session && <RegistrationRefundQueue userId={session.user.id} language={language} />}
  </section>;
}
