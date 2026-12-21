import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { PasswordUpdateForm } from "@/features/auth/components/password-update-form";
import { routes } from "@/app/routes";

export default function ChangePasswordRoute() {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  return (
    <AuthPageFrame
      title={t("changePassword")}
      subtitle={t("changePassword")}
      showTournamentRegistrationMessage={false}
    >
      <p className="account-auth-muted">{t("youAlreadySignedIn")}</p>
      <PasswordUpdateForm onSuccess={() => navigate(routes.home, { replace: true })} />
    </AuthPageFrame>
  );
}
