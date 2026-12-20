import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useTranslation } from "react-i18next";
import { afterEach, describe, expect, it } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { useLanguage } from "@/hooks/use-language";

function TranslationProbe() {
  const { language, changeLanguage } = useLanguage();
  const { t } = useTranslation("home", { lng: language });
  return <><p>{t("greeting", { name: "Ana" })}</p><button onClick={() => changeLanguage("en")}>English</button></>;
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("LanguageProvider", () => {
  it("uses the URL language and updates translations, the URL, and the document language", async () => {
    window.history.replaceState(null, "", "/?lang=pt");
    render(<LanguageProvider><TranslationProbe /></LanguageProvider>);

    expect(screen.getByText("Olá, Ana.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByText("Hello, Ana.")).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("lang")).toBe("en");
    await waitFor(() => expect(document.documentElement.lang).toBe("en"));
    expect(window.localStorage.getItem("registrationLanguage")).toBe("en");
  });
});
