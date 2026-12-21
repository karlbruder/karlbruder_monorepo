import { useTranslation } from "react-i18next";
import { useSupabaseAuthRedirectError } from "@/features/auth/hooks/use-supabase-auth-redirect-error";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useSearchParams, useNavigate } from "react-router-dom";
import SignInForm from "@/features/auth/components/sign-in-form";
import { isTournamentRegistrationPath, getReturnToPath, hasSessionExpiredParameter } from "@/features/auth/utils/account-navigation";
import { routes } from "@/app/routes";

export default function SignInRoute() {
  const auth = useAuthSession();
  const { t } = useTranslation("common");
  const [searchParams] = useSearchParams();
  const returnTo = getReturnToPath(searchParams) ?? routes.home;
  const navigate = useNavigate();
  const redirectError = useSupabaseAuthRedirectError("sign_in");
  return (
    <AuthPageFrame
      title={t("signInToGuild")}
      subtitle={t("welcomeBack")}
      showTournamentRegistrationMessage={isTournamentRegistrationPath(returnTo)}
    >
      <SignInForm
        redirectError={redirectError}
        returnTo={returnTo}
        authLoading={auth.authLoading}
        authError={auth.authError}
        onGoogleSignIn={() => auth.signInWithGoogle(`${window.location.origin}${returnTo}`)}
        sessionExpiredNotice={hasSessionExpiredParameter(searchParams)}
        onClearSessionLapsedNotice={auth.clearSessionLapsedNotice}
        onSuccess={() => navigate(returnTo, { replace: true })}
      />
    </AuthPageFrame>
  );
}
