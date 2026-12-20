import { useTranslation } from "react-i18next";
import { legalRoutes } from "@/config/legal-routes";
import { localeFor } from "@/lib/i18n";

export function ApplicationFooter() {
  const { t, i18n } = useTranslation("common");
  const locale = localeFor(i18n.resolvedLanguage === "en" ? "en" : "pt");
  return (
    <footer className="application-footer">
      <nav className="application-footer-links" aria-label={t("footerLegalNavigation")} lang={locale}>
        <a href={legalRoutes.terms}>{t("termsOfUse")}</a>
        <a href={legalRoutes.privacy}>{t("privacyPolicy")}</a>
      </nav>
    </footer>
  );
}
