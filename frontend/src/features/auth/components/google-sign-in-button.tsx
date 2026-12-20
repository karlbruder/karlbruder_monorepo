import { useTranslation } from "react-i18next";
import { type TranslationKey, type AppLanguage } from "@/lib/i18n";

export function GoogleSignInButton({
  language,
  loading,
  onSignIn,
  secondary = true,
  labelKey = "continueWithGoogle",
}: {
  language: AppLanguage;
  loading: boolean;
  onSignIn: () => Promise<void>;
  secondary?: boolean;
  labelKey?: TranslationKey;
}) {
  const { t } = useTranslation("common", { lng: language });
  return (
    <button
      className={`google-btn${secondary ? " secondary" : ""}`}
      type="button"
      onClick={onSignIn}
      disabled={loading}
    >
      {t(loading ? "signingIn" : labelKey)}
    </button>
  );
}

