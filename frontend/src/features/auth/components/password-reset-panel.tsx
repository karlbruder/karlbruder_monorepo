import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { accountRoutes } from "@/config/account-routes";
import { AuthStatusNotice } from "@/features/auth/components/auth-status-notice";
import { PasswordUpdateForm } from "@/features/auth/components/password-update-form";

type Props = {
  redirectError: string | null;
  onSuccess: () => void;
  authReady: boolean;
  hasSession: boolean;
};

export default function PasswordResetPanel({ redirectError, onSuccess, authReady, hasSession }: Props) {
  const { t } = useTranslation("common");

  if (!authReady) {
    return <p role="status">{t("restoringSession")}</p>;
  }

  if (!hasSession) {
    return (
      <>
        {redirectError ? (
          <>
            <p className="account-auth-error" role="alert">{redirectError}</p>
            <Link
              className="account-auth-submit"
              to={accountRoutes.recover}
              style={{ display: "inline-block", textAlign: "center", textDecoration: "none" }}
            >
              {t("forgotMyPassword")}
            </Link>
          </>
        ) : (
          <>
            <AuthStatusNotice kind="expired" />
            <Link
              className="account-auth-submit"
              to={accountRoutes.signIn}
              style={{ display: "inline-block", textAlign: "center", textDecoration: "none" }}
            >
              {t("backToSignIn")}
            </Link>
          </>
        )}
      </>
    );
  }

  return (
    <>
      {redirectError && <p className="account-auth-error" role="alert">{redirectError}</p>}
      <PasswordUpdateForm onSuccess={onSuccess} />
    </>
  );
}
