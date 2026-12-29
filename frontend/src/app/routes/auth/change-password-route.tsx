import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/page-header";
import { ApplicationFooter } from "@/components/application-footer";
import { PasswordUpdateForm } from "@/features/auth/components/password-update-form";
import { routes } from "@/routes";
import "@/features/auth/components/account-auth.css";

export default function ChangePasswordRoute() {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  return (
    <div className="application-page">
      <main className="application-body">
        <PageHeader eyebrow={t("account")} title={t("changePassword")} />
        <div className="account-password-form">
          <PasswordUpdateForm onSuccess={() => navigate(routes.home, { replace: true })} />
        </div>
      </main>
      <ApplicationFooter />
    </div>
  );
}
