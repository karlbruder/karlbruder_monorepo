import { useTranslation } from "react-i18next";
import { useSupabaseAuthRedirectError } from "@/features/auth/hooks/use-supabase-auth-redirect-error";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useSearchParams, useNavigate } from "react-router-dom";
import PasswordResetPanel from "@/features/auth/components/password-reset-panel";
import { getReturnToPath } from "@/features/auth/utils/account-navigation";
import { routes } from "@/app/routes";

export default function ResetPasswordRoute() {
  const auth = useAuthSession();
  const { t } = useTranslation("common");
  const [searchParams] = useSearchParams();
  const returnTo = getReturnToPath(searchParams) ?? routes.home;
  const navigate = useNavigate();
  const redirectError = useSupabaseAuthRedirectError("update_password");
  return (
    <AuthPageFrame
      title={t("chooseNewPassword")}
      subtitle={t("chooseNewPassword")}
      showTournamentRegistrationMessage={false}
    >
      <PasswordResetPanel
        redirectError={redirectError}
        authReady={auth.authReady}
        hasSession={Boolean(auth.session)}
        onSuccess={() => navigate(returnTo, { replace: true })}
      />
    </AuthPageFrame>
  );
}
