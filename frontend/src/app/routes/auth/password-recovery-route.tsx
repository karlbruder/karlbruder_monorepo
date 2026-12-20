import { useTranslation } from "react-i18next";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { useSearchParams } from "react-router-dom";
import PasswordRecoveryForm from "@/features/auth/components/password-recovery-form";
import { accountRoutes } from "@/config/account-routes";
import { getReturnToPath } from "@/features/auth/utils/account-navigation";

export default function PasswordRecoveryRoute() {
  const { t } = useTranslation("common");
  const [searchParams] = useSearchParams();
  const returnTo = getReturnToPath(searchParams) ?? accountRoutes.signIn;
  return (
    <AuthPageFrame
      title={t("recoverAccess")}
      subtitle={t("recoverAccess")}
      showTournamentRegistrationMessage={false}
    >
      <PasswordRecoveryForm
        returnTo={returnTo}
      />
    </AuthPageFrame>
  );
}
