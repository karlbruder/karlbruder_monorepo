import { i18n } from "@/lib/i18n";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useLanguage } from "@/hooks/use-language";
import SignUpForm from "@/features/auth/components/sign-up-form";
import { accountRoutes } from "@/config/account-routes";
import { isTournamentRegistrationPath, getReturnToPath } from "@/features/auth/utils/account-navigation";

export default function SignUpRoute() {
  const auth = useAuthSession();
  const { language } = useLanguage();
  const [searchParams] = useSearchParams();
  const returnTo = getReturnToPath(searchParams) ?? "/";
  const navigate = useNavigate();
  return (
    <AuthPageFrame
      language={language}
      title={i18n.t("createGuildAccount", { lng: language, ns: "common" })}
      subtitle={i18n.t("joinUs", { lng: language, ns: "common" })}
      showTournamentRegistrationMessage={isTournamentRegistrationPath(returnTo)}
    >
      <SignUpForm
        language={language}
        returnTo={returnTo}
        authLoading={auth.authLoading}
        authError={auth.authError}
        onGoogleSignIn={() => auth.signInWithGoogle(`${window.location.origin}${returnTo}`)}
        onSuccess={(email, hasSession) =>
          hasSession
            ? navigate(returnTo, { replace: true })
            : navigate(`${accountRoutes.checkEmail}?email=${encodeURIComponent(email)}&returnTo=${encodeURIComponent(returnTo)}`, { replace: true })
        }
      />
    </AuthPageFrame>
  );
}
