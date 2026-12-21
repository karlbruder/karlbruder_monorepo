import { useTranslation } from "react-i18next";
import { localeFor } from "@/lib/i18n";
import { routes } from "@/app/routes";

export function ApplicationFooter() {
  const { t, i18n } = useTranslation("common");
  const locale = localeFor(i18n.resolvedLanguage === "en" ? "en" : "pt");
  return (
    <footer className="application-footer">
      <nav className="application-footer-links" aria-label={t("footerLegalNavigation")} lang={locale}>
        <a href={routes.terms}>{t("termsOfUse")}</a>
        <a href={routes.privacy}>{t("privacyPolicy")}</a>
      </nav>
    </footer>
  );
}
