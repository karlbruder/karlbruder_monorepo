import { useTranslation } from "react-i18next";
import { type AppLanguage } from "@/lib/i18n";
import { Link } from "react-router-dom";
import { accountRoutes } from "@/config/account-routes";
import { buildSignInPath } from "@/features/auth/utils/account-navigation";
import { GoogleSignInButton } from "@/features/auth/components/google-sign-in-button";
import "@/features/auth/components/account-auth.css";

type Props = {
  language: AppLanguage;
  returnTo: string;
  googleLoading: boolean;
  onGoogleSignIn: () => Promise<void>;
};

export default function RegistrationSignInPrompt({
  language,
  returnTo,
  googleLoading,
  onGoogleSignIn,
}: Props) {
  const { t } = useTranslation("common", { lng: language });

  return (
    <div className="registration-sign-in-actions">
      <GoogleSignInButton language={language} loading={googleLoading} onSignIn={onGoogleSignIn} labelKey="signInWithGoogle" />
      <Link className="account-email-link" to={buildSignInPath(returnTo)}>
        {t("signInWithEmail")}
      </Link>
      <p className="account-auth-muted">
        {t("noAccountYet")}{" "}
        <Link to={`${accountRoutes.signUp}?returnTo=${encodeURIComponent(returnTo)}`}>{t("createAccount")}</Link>
      </p>
    </div>
  );
}
