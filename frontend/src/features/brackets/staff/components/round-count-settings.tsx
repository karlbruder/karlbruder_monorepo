import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BracketActions } from "@/features/brackets/staff/hooks/use-staff-bracket";

type Props = {
  roundCount: number | null;
  configuredRoundCount: number | null | undefined;
  busy: boolean;
  setRoundCount: BracketActions["setRoundCount"];
  completedRounds?: number;
  onDraftChange?: (dirty: boolean) => void;
};

export function RoundCountSettings({ roundCount, configuredRoundCount, busy, setRoundCount, completedRounds = 0, onDraftChange }: Props) {
  const { t } = useTranslation("bracket");
  const [draft, setDraft] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  async function save(value: number | null) {
    setSaved(false);
    try {
      await setRoundCount(value);
      form.current?.dispatchEvent(new Event("form-saved", { bubbles: true }));
      setDraft(null);
      onDraftChange?.(false);
      setSaved(true);
    } catch {
      // The parent displays the server error and the draft remains editable.
    }
  }

  const valid = draft !== null && /^[0-9]+$/.test(draft) && Number.isSafeInteger(Number(draft)) && Number(draft) > completedRounds && Number(draft) > 0;
  const error = completedRounds
    ? t("roundCountExceedsCompleted", { completed: completedRounds })
    : t("roundCountPositive");

  return (
    <form ref={form} className="bc-edit" noValidate onSubmit={event => {
      event.preventDefault();
      if (valid) void save(Number(draft));
    }}>
      <label>{t("qualificationRoundCount")}
        <input type="text" inputMode="numeric" required disabled={busy} aria-invalid={draft !== null && !valid}
          aria-describedby={draft !== null && !valid ? "round-count-error" : undefined}
          value={draft ?? roundCount ?? ""}
          onChange={event => { setDraft(event.target.value); setSaved(false); onDraftChange?.(true); }} />
      </label>
      {draft !== null && !valid && <p id="round-count-error" role="alert" className="bc-error">{error}</p>}
      <p className="bc-muted">{t("roundCountDefaultHelp")}</p>
      <div className="bc-actions">
        <button type="submit" disabled={busy || !valid}>{t("saveRoundCount")}</button>
        {!completedRounds && <button type="button" disabled={busy || configuredRoundCount == null} onClick={() => void save(null)}>{t("useDefaultRoundCount")}</button>}
        {draft !== null && <button type="button" disabled={busy} onClick={() => { setDraft(null); setSaved(false); onDraftChange?.(false); form.current?.dispatchEvent(new Event("form-saved", { bubbles: true })); }}>{t("discardRoundCount")}</button>}
      </div>
      {saved && <p role="status">{t("roundCountUpdated")}</p>}
    </form>
  );
}
