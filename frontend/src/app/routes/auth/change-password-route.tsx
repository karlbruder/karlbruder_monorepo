import { i18n } from "@/lib/i18n";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "@/hooks/use-language";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { PasswordUpdateForm } from "@/features/auth/components/password-update-form";

export default function ChangePasswordRoute() {
  const { language } = useLanguage();
  const navigate = useNavigate();
  return (
    <AuthPageFrame
      language={language}
      title={i18n.t("changePassword", { lng: language, ns: "common" })}
      subtitle={i18n.t("changePassword", { lng: language, ns: "common" })}
      showTournamentRegistrationMessage={false}
    >
      <p className="account-auth-muted">{i18n.t("youAlreadySignedIn", { lng: language, ns: "common" })}</p>
      <PasswordUpdateForm language={language} onSuccess={() => navigate("/", { replace: true })} />
    </AuthPageFrame>
  );
}
