import { useTranslation } from "react-i18next";
import { Outlet } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { useLanguage } from "@/hooks/use-language";
import { ApplicationFooter } from "@/components/application-footer";
import "@/features/tournament/staff/components/payment-reviews.css";

export function StaffLayout({ matchWorkspace = false }: { matchWorkspace?: boolean }) {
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
            <Outlet />
          </>
        )}
      </main>
      {!matchWorkspace && <ApplicationFooter />}
    </div>
  );
}
