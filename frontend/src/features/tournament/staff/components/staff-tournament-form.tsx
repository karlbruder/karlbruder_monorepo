import { useTranslation } from "react-i18next";
import { Toast } from "@/components/toast";
import { HeaderIcon } from "@/components/header-icon";
import { TournamentSettingsSection } from "@/features/tournament/staff/components/tournament-settings-section";
import { captureSessionScope } from "@/lib/session-scope";
import { createPortal } from "react-dom";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { saveStaffTournament } from "@/features/tournament/staff/api/staff-tournaments";
import { StaffBracketSettings } from "@/features/tournament/staff/components/staff-bracket-settings";
import { withDisciplineCapacity, preserveDisciplineSettings, bracketSettingsError } from "@/features/tournament/staff/utils/staff-bracket-settings";
import { staffScoringIsSupported } from "@/features/tournament/staff/utils/staff-bracket-scoring";
import { StaffTournamentAdministrativeFields } from "@/features/tournament/staff/components/staff-tournament-fields";
import { staffTournamentFieldValuesFromEvent } from "@/features/tournament/staff/utils/staff-tournament-field-model";
import { saveErrorMessage, tournamentPayloadFromFields } from "@/features/tournament/staff/utils/staff-tournament-save";
import type { StaffTournament, BracketSettings } from "@/features/tournament/api/schemas";

export const STAFF_TOURNAMENT_FORM_ID = "staff-tournament-form";
export const STAFF_TOURNAMENT_SAVE_SLOT_ID = "staff-tournament-save-slot";

export function StaffTournamentForm({
  userId,
  event,
  onSaved,
  saveSlotId,
}: {
  userId: string;
  event: StaffTournament;
  onSaved: (saved: StaffTournament) => void;
  saveSlotId?: string;
}) {
  const { t } = useTranslation("staffTournament");
  const { t: tBracket } = useTranslation("bracket");
  const [originalBracketSettings] = useState<BracketSettings | null>(
    () => event.bracket_settings ?? null,
  );
  const [bracketSettings, setBracketSettings] = useState<BracketSettings | null>(
    originalBracketSettings,
  );
  const [originalValues, setOriginalValues] = useState(() => staffTournamentFieldValuesFromEvent(event));
  const [values, setValues] = useState(originalValues);
  const [observedStart, setObservedStart] = useState(event.starts_at);
  if (event.starts_at !== observedStart) {
    const startsOn = staffTournamentFieldValuesFromEvent(event).startsOn;
    setObservedStart(event.starts_at);
    setValues(current => current.startsOn === originalValues.startsOn ? { ...current, startsOn } : current);
    setOriginalValues(current => ({ ...current, startsOn }));
  }
  const bracketSettingsChanged =
    values.competitorCapacity !== originalValues.competitorCapacity ||
    JSON.stringify(bracketSettings) !== JSON.stringify(originalBracketSettings);
  const validateBracketSettings = bracketSettingsChanged;
  const unsupportedScoring = !staffScoringIsSupported(bracketSettings);

  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const bracketError = bracketSettingsError(bracketSettings, t);
  const [saveSlot, setSaveSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    setSaveSlot(saveSlotId ? document.getElementById(saveSlotId) : null);
  }, [saveSlotId]);
  const saveDisabled =
    pending
    || (validateBracketSettings && (Boolean(bracketError) || unsupportedScoring));
  const saveTitle =
    validateBracketSettings && unsupportedScoring
      ? tBracket("unsupportedScoringFull")
      : undefined;
  const saveBar = (
    <div className="staff-tournament-save">
      {validateBracketSettings && (bracketError || unsupportedScoring) && (
        <span className="staff-tournament-save-error">{bracketError || tBracket("unsupportedScoringFull")}</span>
      )}
      <button
        className="staff-primary-button"
        form={STAFF_TOURNAMENT_FORM_ID}
        disabled={saveDisabled}
        title={saveTitle}
      >
        <HeaderIcon name="save" />
        {pending
          ? t("saving")
          : t("saveTournament")}
      </button>
    </div>
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    setSaved(false);
    if (validateBracketSettings && bracketError) return;
    if (validateBracketSettings && !staffScoringIsSupported(bracketSettings)) {
      setError(tBracket("unsupportedScoringFull"));
      return;
    }

    const scope = captureSessionScope();
    inFlight.current = true;
    setPending(true);
    setError(null);

    try {
      const payload = tournamentPayloadFromFields(values, originalValues, event);
      if (bracketSettings && bracketSettingsChanged) {
        const capacity = values.competitorCapacity.trim();
        payload.bracket_settings = {
          ...bracketSettings,
          disciplines: withDisciplineCapacity(bracketSettings.disciplines, capacity ? Number(capacity) : null),
        };
      }
      const saved = await saveStaffTournament(
        userId,
        payload,
        String(event.id),
      );
      if (scope.isCurrent()) {
        setSaved(true);
        document.getElementById(STAFF_TOURNAMENT_FORM_ID)?.dispatchEvent(new Event("form-saved", { bubbles: true }));
        onSaved(saved);
      }
    } catch (caught) {
      if (scope.isCurrent()) setError(caught);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <form
      id={STAFF_TOURNAMENT_FORM_ID}
      className="staff-tournament-form review-card staff-bracket-edit"
      onSubmit={submit}
      onChangeCapture={() => setSaved(false)}
      onInvalidCapture={event => {
        let section = (event.target as HTMLElement).closest("details");
        while (section) {
          section.open = true;
          section = section.parentElement?.closest("details") ?? null;
        }
      }}
    >
      <p>
        {t("datesUseBrowserTimeZone", { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })}
      </p>

      <TournamentSettingsSection title={t("administrativeSettings")} icon="settings">
      <StaffTournamentAdministrativeFields multipleDisciplines={(bracketSettings?.disciplines.length ?? 0) > 1} values={values} onChange={setValues} />
      </TournamentSettingsSection>

      <TournamentSettingsSection title={t("competitionSettings")} icon="matches">
      <StaffBracketSettings
        value={bracketSettings}
        onChange={next => {
          const { settings, capacity } = preserveDisciplineSettings(bracketSettings, next, values.competitorCapacity);
          setBracketSettings(settings);
          if (capacity !== values.competitorCapacity) setValues({ ...values, competitorCapacity: capacity });
        }}
        disabled={pending}
      />
      </TournamentSettingsSection>

      {error != null && (
        <Toast
          variant="error"
          message={saveErrorMessage(error, t)}
          dismissLabel={t("dismissNotification")}
          onDismiss={() => setError(null)}
        />
      )}

      {saved && (
        <Toast
          variant="success"
          message={t("tournamentChangesSaved")}
          dismissLabel={t("dismissNotification")}
          onDismiss={() => setSaved(false)}
        />
      )}

      {saveSlotId
        ? (saveSlot ? createPortal(saveBar, saveSlot) : null)
        : saveBar}
    </form>
  );
}
