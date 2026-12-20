import { i18n } from "@/lib/i18n";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useLanguage } from "@/hooks/use-language";
import { accountRoutes } from "@/config/account-routes";
import EmailVerificationForm from "@/features/auth/components/email-verification-form";
import { isTournamentRegistrationPath, getReturnToPath } from "@/features/auth/utils/account-navigation";

export default function CheckEmailRoute() {
  const { language } = useLanguage();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const returnTo = getReturnToPath(searchParams) ?? "/";
  const email = searchParams.get("email");
  const signUpPath = `${accountRoutes.signUp}?returnTo=${encodeURIComponent(returnTo)}`;
  return (
    <AuthPageFrame
      language={language}
      title={i18n.t("checkEmail", { lng: language, ns: "common" })}
      subtitle={i18n.t("checkEmail", { lng: language, ns: "common" })}
      showTournamentRegistrationMessage={isTournamentRegistrationPath(returnTo)}
    >
      {email ? (
        <EmailVerificationForm
          language={language}
          returnTo={returnTo}
          email={email}
          onVerified={() => navigate(returnTo, { replace: true })}
        />
      ) : (
        <>
          <p className="account-auth-muted">{i18n.t("accountEmailMissing", { lng: language, ns: "common" })}</p>
          <p className="account-auth-switch">
            <Link to={signUpPath}>{i18n.t("backToCreateAccount", { lng: language, ns: "common" })}</Link>
          </p>
        </>
      )}
    </AuthPageFrame>
  );
}
