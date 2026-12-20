import { useTranslation } from "react-i18next";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useSearchParams, useNavigate } from "react-router-dom";
import SignUpForm from "@/features/auth/components/sign-up-form";
import { accountRoutes } from "@/config/account-routes";
import { isTournamentRegistrationPath, getReturnToPath } from "@/features/auth/utils/account-navigation";

export default function SignUpRoute() {
  const auth = useAuthSession();
  const { t } = useTranslation("common");
  const [searchParams] = useSearchParams();
  const returnTo = getReturnToPath(searchParams) ?? "/";
  const navigate = useNavigate();
  return (
    <AuthPageFrame
      title={t("createGuildAccount")}
      subtitle={t("joinUs")}
      showTournamentRegistrationMessage={isTournamentRegistrationPath(returnTo)}
    >
      <SignUpForm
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
