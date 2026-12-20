import { i18n } from "@/lib/i18n";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { useSearchParams } from "react-router-dom";
import { useLanguage } from "@/hooks/use-language";
import PasswordRecoveryForm from "@/features/auth/components/password-recovery-form";
import { accountRoutes } from "@/config/account-routes";
import { getReturnToPath } from "@/features/auth/utils/account-navigation";

export default function PasswordRecoveryRoute() {
  const { language } = useLanguage();
  const [searchParams] = useSearchParams();
  const returnTo = getReturnToPath(searchParams) ?? accountRoutes.signIn;
  return (
    <AuthPageFrame
      language={language}
      title={i18n.t("recoverAccess", { lng: language, ns: "common" })}
      subtitle={i18n.t("recoverAccess", { lng: language, ns: "common" })}
      showTournamentRegistrationMessage={false}
    >
      <PasswordRecoveryForm
        language={language}
        returnTo={returnTo}
      />
    </AuthPageFrame>
  );
}
