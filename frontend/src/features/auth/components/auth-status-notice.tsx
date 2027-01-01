import { StatusNotice } from "@/components/status-notice";
import { useTranslation } from "react-i18next";

export function AuthStatusNotice({ kind }: { kind: "expired" | "unavailable" }) {
  const { t } = useTranslation("common");
  if (kind === "expired") {
    return (
      <StatusNotice variant="info">
        <strong>{t("sessionExpired")}</strong>
        <p className="account-auth-muted">{t("signInToContinueWithTournament")}</p>
      </StatusNotice>
    );
  }
  return (
    <StatusNotice variant="error">
      <strong>{t("serviceTemporarilyUnavailable")}</strong>
      <p className="account-auth-muted">{t("unableToReachSignInService")}</p>
    </StatusNotice>
  );
}
