import { i18n, type AppLanguage } from "@/lib/i18n";
import { useState, type ReactNode } from "react";
import { downloadTournamentDocument, type DocumentPurpose } from "@/features/tournament/api/tournaments";

export function TournamentDocumentButton({ label, children, className, tournamentId, purpose, versionId, userId, language }: {
  label: string;
  children?: ReactNode;
  className?: string;
  tournamentId: number;
  purpose?: DocumentPurpose;
  versionId: number;
  userId: string;
  language: AppLanguage;
}) {
  const [state, setState] = useState<"ready" | "loading" | "error">("ready");
  const pending = state === "loading";

  async function openDocument() {
    if (pending) return;
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      setState("error");
      return;
    }
    tab.opener = null;
    setState("loading");
    let objectUrl: string | undefined;
    try {
      const file = await downloadTournamentDocument(tournamentId, purpose, versionId, userId);
      if (tab.closed) throw new Error("policy-tab-closed");
      const url = URL.createObjectURL(file);
      objectUrl = url;
      tab.location.replace(url);
      // Keep the bytes available while the browser's viewer can still use them.
      const release = window.setInterval(() => {
        if (!tab.closed) return;
        window.clearInterval(release);
        URL.revokeObjectURL(url);
      }, 1000);
      setState("ready");
    } catch {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      tab.close();
      setState("error");
    }
  }

  return (
    <span className="registration-policy">
      <button type="button" className={className ?? "registration-policy-open"} aria-disabled={pending}
        aria-label={`${label} ${i18n.t("opensInNewTab", { lng: language, ns: "common" })}`} onClick={() => void openDocument()}>
        {children ?? <>{i18n.t("view", { lng: language, ns: "common" })} {label.toLowerCase()} <span aria-hidden="true">↗</span></>}
      </button>
      {pending && <span className="registration-help" role="status">{i18n.t("openingDocument", { lng: language, ns: "common" })}</span>}
      {state === "error" && <span className="registration-field-error" role="alert">{i18n.t("couldNotOpenDocument", { lng: language, ns: "common" })}</span>}
    </span>
  );
}
