import { i18n } from "@/lib/i18n";
import { useSupabaseAuthRedirectError } from "@/features/auth/hooks/use-supabase-auth-redirect-error";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useLanguage } from "@/hooks/use-language";
import PasswordResetPanel from "@/features/auth/components/password-reset-panel";
import { getReturnToPath } from "@/features/auth/utils/account-navigation";

export default function ResetPasswordRoute() {
  const auth = useAuthSession();
  const { language } = useLanguage();
  const [searchParams] = useSearchParams();
  const returnTo = getReturnToPath(searchParams) ?? "/";
  const navigate = useNavigate();
  const redirectError = useSupabaseAuthRedirectError(language, "update_password");
  return (
    <AuthPageFrame
      language={language}
      title={i18n.t("chooseNewPassword", { lng: language, ns: "common" })}
      subtitle={i18n.t("chooseNewPassword", { lng: language, ns: "common" })}
      showTournamentRegistrationMessage={false}
    >
      <PasswordResetPanel
        redirectError={redirectError}
        language={language}
        authReady={auth.authReady}
        hasSession={Boolean(auth.session)}
        onSuccess={() => navigate(returnTo, { replace: true })}
      />
    </AuthPageFrame>
  );
}
