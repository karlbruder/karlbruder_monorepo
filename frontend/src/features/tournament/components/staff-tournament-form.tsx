import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Toast } from "@/components/toast";
import { captureSessionScope } from "@/lib/session-scope";
import { createPortal } from "react-dom";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import {
  saveStaffTournament,
  StaffTournamentError,
  type StaffTournament,
} from "@/features/tournament/api/staff-tournaments";
import { StaffBracketSettings } from "@/features/tournament/components/staff-bracket-settings";
import type { BracketSettings } from "@/features/tournament/types/bracket-settings";
import { bracketSettingsError } from "@/features/tournament/utils/staff-bracket-settings";
import { staffScoringIsSupported } from "@/features/tournament/utils/staff-bracket-scoring";
import { StaffTournamentAdministrativeFields } from "@/features/tournament/components/staff-tournament-fields";
import {
  staffTournamentAdministrativeFields,
  staffTournamentFieldValuesFromEvent,
} from "@/features/tournament/utils/staff-tournament-field-model";
import type {
  StaffTournamentFieldLabelKey,
  StaffTournamentFieldValues,
} from "@/features/tournament/types/staff-tournament-fields";
import {
  isTournamentTimestampField,
  tournamentInstantFromDateInput,
} from "@/features/tournament/utils/staff-tournament-dates";

function saveErrorMessage(error: unknown, t: TFunction<"staffTournament">): string {
  const generic = t("couldNotSaveTournament");
  if (!(error instanceof StaffTournamentError)) return generic;
  if (error.status === 401 || error.status === 403)
    return t("accessDeniedStaff");
  if (error.status === 404 || (error.status === 409 && ["Product is inactive", "Product already offered", "Duplicate product"].includes(String(error.detail))))
    return t("selectedProductUnavailable");
  if (error.status === 409) {
    if (error.detail === "Tournament slug already exists")
      return t("slugInUse");
    if (error.detail === "Capacity cannot be below confirmed participation")
      return t("capacityBelowConfirmed");
    return t("tournamentConflict");
  }
  if (error.status !== 422) return generic;
  if (error.detail === "Refunds require a cancellation policy") return t("publishCancellationPolicyBeforeRefunds");
  if (Array.isArray(error.detail)) {
    const validationMessages: [string, StaffTournamentFieldLabelKey | "chooseSwissAndRoundRobin" | "onlyCleanScoring" | "selectControlPointsOfThree" | "endDateBeforeStart" | "registrationCloseBeforeOpen"][] = [
      ["unsupported_competition_format", "chooseSwissAndRoundRobin"],
      ["unsupported_scoring_method", "onlyCleanScoring"],
      ["unsupported_control_points", "selectControlPointsOfThree"],
      ["ends_at must not precede starts_at", "endDateBeforeStart"],
      ["registration_closes_on must not precede registration_opens_on", "registrationCloseBeforeOpen"],
    ];
    for (const item of error.detail) {
      if (!item || typeof item !== "object") continue;
      const type = "type" in item && typeof item.type === "string" ? item.type : "";
      const text = "msg" in item && typeof item.msg === "string" ? item.msg : "";
      const message = validationMessages.find(([detail]) => type === detail || text.includes(detail));
      if (message) return t(message[1]);
    }
    const names = error.detail.flatMap((item: unknown) => {
      if (!item || typeof item !== "object" || !("loc" in item) || !Array.isArray(item.loc)) return [];
      const location: unknown[] = item.loc;
      const field = staffTournamentAdministrativeFields.find(entry => entry.payloadKey === location[location.length - 1]);
      if (field?.payloadKey === "slug") return [t("slugHint")];
      return field ? [t(field.labelKey)] : [];
    });
    if (names.length) return t("checkTheseFields", { fields: [...new Set(names)].join(", ") });
    return t("checkFieldsAndDateOrder");
  }
  return generic;
}

function tournamentPayloadFromFields(
  values: StaffTournamentFieldValues,
  originalValues: StaffTournamentFieldValues,
  event: StaffTournament,
) {
  const payload: Record<string, unknown> = {
    is_internal: values.isInternal,
    is_registration_closed: values.isRegistrationClosed,
    refunds_allowed: values.refundsAllowed,
  };
  for (const field of staffTournamentAdministrativeFields) {
    const value = values[field.key].trim();
    payload[field.payloadKey] = !value
      ? null
      : isTournamentTimestampField(field.payloadKey)
        ? value === originalValues[field.key]
          ? event[field.payloadKey]
          : tournamentInstantFromDateInput(value, field.payloadKey)
        : field.payloadKey === "competitor_capacity"
          ? Number(value)
          : value;
  }
  return payload;
}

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
  const { t: tCompetition } = useTranslation("competition");
  const [originalBracketSettings] = useState<BracketSettings | null>(
    () => (event?.bracket_settings as BracketSettings | null | undefined) ?? null,
  );
  const [bracketSettings, setBracketSettings] = useState<BracketSettings | null>(
    originalBracketSettings,
  );
  const competitionSettingsChanged =
    JSON.stringify(bracketSettings) !== JSON.stringify(originalBracketSettings);
  const validateCompetitionSettings = competitionSettingsChanged;
  const unsupportedScoring = !staffScoringIsSupported(bracketSettings);

  const [originalValues] = useState(() => staffTournamentFieldValuesFromEvent(event));
  const [values, setValues] = useState(originalValues);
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
    || (validateCompetitionSettings && (Boolean(bracketError) || unsupportedScoring));
  const saveTitle =
    validateCompetitionSettings && unsupportedScoring
      ? tCompetition("unsupportedScoringFull")
      : undefined;
  const saveBar = (
    <p className="staff-tournament-save">
      <button
        className="staff-primary-button"
        form={STAFF_TOURNAMENT_FORM_ID}
        disabled={saveDisabled}
        title={saveTitle}
      >
        {pending
          ? t("saving")
          : t("saveTournament")}
      </button>
    </p>
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    setSaved(false);
    if (validateCompetitionSettings && bracketError) return;
    if (validateCompetitionSettings && !staffScoringIsSupported(bracketSettings)) {
      setError(tCompetition("unsupportedScoringFull"));
      return;
    }

    const scope = captureSessionScope();
    inFlight.current = true;
    setPending(true);
    setError(null);

    try {
      const payload = tournamentPayloadFromFields(values, originalValues, event);
      if (bracketSettings && competitionSettingsChanged) {
        payload.bracket_settings = bracketSettings;
      }
      const saved = await saveStaffTournament(
        userId,
        payload,
        String(event.id),
      );
      if (scope.isCurrent()) {
        setSaved(true);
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
    >
      <p>
        {t("datesUseBrowserTimeZone", { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })}
      </p>

      <StaffTournamentAdministrativeFields values={values} onChange={setValues} />

      <StaffBracketSettings
        value={bracketSettings}
        onChange={setBracketSettings}
        disabled={pending}
      />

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
