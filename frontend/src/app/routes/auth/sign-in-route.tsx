import { i18n } from "@/lib/i18n";
import { useSupabaseAuthRedirectError } from "@/features/auth/hooks/use-supabase-auth-redirect-error";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useLanguage } from "@/hooks/use-language";
import SignInForm from "@/features/auth/components/sign-in-form";
import { isTournamentRegistrationPath, getReturnToPath, hasSessionExpiredParameter } from "@/features/auth/utils/account-navigation";

export default function SignInRoute() {
  const auth = useAuthSession();
  const { language } = useLanguage();
  const [searchParams] = useSearchParams();
  const returnTo = getReturnToPath(searchParams) ?? "/";
  const navigate = useNavigate();
  const redirectError = useSupabaseAuthRedirectError(language, "sign_in");
  return (
    <AuthPageFrame
      language={language}
      title={i18n.t("signInToGuild", { lng: language, ns: "common" })}
      subtitle={i18n.t("welcomeBack", { lng: language, ns: "common" })}
      showTournamentRegistrationMessage={isTournamentRegistrationPath(returnTo)}
    >
      <SignInForm
        redirectError={redirectError}
        language={language}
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
