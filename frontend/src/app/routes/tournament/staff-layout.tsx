import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useLanguage } from "@/hooks/use-language";
import { ApplicationFooter } from "@/components/application-footer";
import "@/features/tournament/components/payment-reviews.css";
import { routes } from "@/app/routes";

export function StaffLayout() {
  const { session } = useAuthSession();
  const { locale } = useLanguage();
  const { t } = useTranslation(["staffNavigation", "common"]);
  return (
    <div className="application-page" lang={locale}>
      <main className="application-body payment-reviews">
        <p className="eyebrow">{t("guild")}</p>
        {session?.user.app_metadata?.karlbruder_role !== "admin" ? (
          <p role="alert">{t("accessDenied")}</p>
        ) : (
          <>
            <nav className="staff-nav" aria-label={t("panel")}>
              <NavLink to={routes.staffTournaments}>{t("tournaments")}</NavLink>
              <NavLink to={routes.staffProducts}>{t("products")}</NavLink>
              <NavLink to={routes.staffPaymentReviews}>{t("payments")}</NavLink>
              <NavLink to={routes.staffUpgradeRequests}>{t("registrationChanges")}</NavLink>
              <NavLink to={routes.staffRefunds}>{t("refunds", { ns: "common" })}</NavLink>
              <NavLink to={routes.staffUsers}>{t("userAccounts")}</NavLink>
            </nav>
            <Outlet />
          </>
        )}
      </main>
      <ApplicationFooter />
    </div>
  );
}
