import { useTranslation } from "react-i18next";
import { type TranslationKey } from "@/lib/i18n";

export function GoogleSignInButton({
  loading,
  onSignIn,
  secondary = true,
  labelKey = "continueWithGoogle",
}: {
  loading: boolean;
  onSignIn: () => Promise<void>;
  secondary?: boolean;
  labelKey?: TranslationKey;
}) {
  const { t } = useTranslation("common");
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

