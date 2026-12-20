import { useTranslation } from "react-i18next";

export function AuthStatusNotice({ kind }: { kind: "expired" | "unavailable" }) {
  const { t } = useTranslation("common");
  if (kind === "expired") {
    return (
      <div className="account-auth-notice info" role="status">
        <strong>{t("sessionExpired")}</strong>
        <p className="account-auth-muted">{t("signInToContinueWithTournament")}</p>
      </div>
    );
  }
  return (
    <div className="account-auth-notice error" role="alert">
      <strong>{t("serviceTemporarilyUnavailable")}</strong>
      <p className="account-auth-muted">{t("unableToReachSignInService")}</p>
    </div>
  );
}
