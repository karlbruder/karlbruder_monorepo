import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useLanguage } from "@/hooks/use-language";
import { ApplicationFooter } from "@/components/application-footer";
import "@/features/tournament/components/payment-reviews.css";

export function StaffLayout() {
  const { session } = useAuthSession();
  const { language } = useLanguage();
  const { t } = useTranslation(["staffNavigation", "common"], { lng: language });
  const en = language === "en";
  return (
    <div className="application-page" lang={en ? "en-US" : "pt-BR"}>
      <main className="application-body payment-reviews">
        <p className="eyebrow">{t("guild")}</p>
        {session?.user.app_metadata?.karlbruder_role !== "admin" ? (
          <p role="alert">{t("accessDenied")}</p>
        ) : (
          <>
            <nav className="staff-nav" aria-label={t("panel")}>
              <NavLink to="/staff/tournaments">{t("tournaments")}</NavLink>
              <NavLink to="/staff/products">{t("products")}</NavLink>
              <NavLink to="/staff/payment-reviews">{t("payments")}</NavLink>
              <NavLink to="/staff/upgrade-requests">{t("registrationChanges")}</NavLink>
              <NavLink to="/staff/refunds">{t("refunds", { ns: "common" })}</NavLink>
              <NavLink to="/staff/users">{t("userAccounts")}</NavLink>
            </nav>
            <Outlet />
          </>
        )}
      </main>
      <ApplicationFooter />
    </div>
  );
}
