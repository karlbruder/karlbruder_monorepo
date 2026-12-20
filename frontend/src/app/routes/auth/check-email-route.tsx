import { useTranslation } from "react-i18next";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { accountRoutes } from "@/config/account-routes";
import EmailVerificationForm from "@/features/auth/components/email-verification-form";
import { isTournamentRegistrationPath, getReturnToPath } from "@/features/auth/utils/account-navigation";

export default function CheckEmailRoute() {
  const { t } = useTranslation("common");
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const returnTo = getReturnToPath(searchParams) ?? "/";
  const email = searchParams.get("email");
  const signUpPath = `${accountRoutes.signUp}?returnTo=${encodeURIComponent(returnTo)}`;
  return (
    <AuthPageFrame
      title={t("checkEmail")}
      subtitle={t("checkEmail")}
      showTournamentRegistrationMessage={isTournamentRegistrationPath(returnTo)}
    >
      {email ? (
        <EmailVerificationForm
          returnTo={returnTo}
          email={email}
          onVerified={() => navigate(returnTo, { replace: true })}
        />
      ) : (
        <>
          <p className="account-auth-muted">{t("accountEmailMissing")}</p>
          <p className="account-auth-switch">
            <Link to={signUpPath}>{t("backToCreateAccount")}</Link>
          </p>
        </>
      )}
    </AuthPageFrame>
  );
}
