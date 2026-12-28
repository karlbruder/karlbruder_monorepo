import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useLanguage } from "@/hooks/use-language";
import { HeaderIcon } from "@/components/header-icon";
import { ApplicationFooter } from "@/components/application-footer";
import "@/features/tournament/staff/components/payment-reviews.css";
import { routes } from "@/routes";

export function StaffLayout({ matchWorkspace = false }: { matchWorkspace?: boolean }) {
  const [navigationOpen, setNavigationOpen] = useState(false);
  const navigationId = useId();
  const navigationToggle = useRef<HTMLButtonElement>(null);
  const { session } = useAuthSession();
  const { locale } = useLanguage();
  const { t } = useTranslation(["staffNavigation", "common"]);
  return (
    <div className={`application-page${matchWorkspace ? " match-workspace" : ""}`} lang={locale}>
      <main className={matchWorkspace ? "match-workspace-body" : "application-body payment-reviews"}>
        {!matchWorkspace && <p className="eyebrow">{t("guild")}</p>}
        {session?.user.app_metadata?.karlbruder_role !== "admin" ? (
          <p role="alert">{t("accessDenied")}</p>
        ) : (
          <>
            {!matchWorkspace && <div className="staff-navigation" onKeyDown={event => {
              if (event.key === "Escape" && navigationOpen) {
                setNavigationOpen(false);
                navigationToggle.current?.focus();
              }
            }}>
              <button ref={navigationToggle} className="staff-nav-toggle" type="button" aria-controls={navigationId} aria-expanded={navigationOpen} onClick={() => setNavigationOpen(open => !open)}>
                <HeaderIcon name="menu" />{t("panel")}
              </button>
              <nav id={navigationId} className={`staff-nav${navigationOpen ? " staff-nav-open" : ""}`} aria-label={t("panel")} onClick={event => {
                if ((event.target as HTMLElement).closest("a")) setNavigationOpen(false);
              }}>
              <NavLink to={routes.staffTournaments}>{t("tournaments")}</NavLink>
              <NavLink to={routes.staffProducts}>{t("products")}</NavLink>
              <NavLink to={routes.staffPaymentReviews}>{t("payments")}</NavLink>
              <NavLink to={routes.staffUpgradeRequests}>{t("registrationChanges")}</NavLink>
              <NavLink to={routes.staffRefunds}>{t("refunds", { ns: "common" })}</NavLink>
              <NavLink to={routes.staffUsers}>{t("userAccounts")}</NavLink>
              </nav>
            </div>}
            <Outlet />
          </>
        )}
      </main>
      {!matchWorkspace && <ApplicationFooter />}
    </div>
  );
}
