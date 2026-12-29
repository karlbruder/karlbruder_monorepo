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
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48" focusable="false">
        <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11c-.5 2.5-1.9 4.7-4 6.1v5.1h6.6c3.9-3.6 6-8.9 6-15.1z" />
        <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9L31 34c-1.8 1.2-4.2 2-7 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3C9.2 39.5 16.1 44 24 44z" />
        <path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.8a20 20 0 0 0 0 17.8l6.8-5.3z" />
        <path fill="#EA4335" d="M24 12c3 0 5.6 1 7.7 3l5.9-5.9C34.1 5.8 29.5 4 24 4 16.1 4 9.2 8.5 5.8 15.1l6.8 5.3C14.2 15.6 18.7 12 24 12z" />
      </svg>
      {t(loading ? "signingIn" : labelKey)}
    </button>
  );
}

