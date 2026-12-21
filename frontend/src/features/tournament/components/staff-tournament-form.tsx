import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Toast } from "@/components/toast";
import { captureSessionScope } from "@/lib/session-scope";
import { createPortal } from "react-dom";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import {
  normalizedDraft,
  useStaffProducts,
  validProductDraft,
  type OfferingSelection,
} from "@/features/tournament/api/staff-products";
import { TournamentProductSelection } from "@/features/tournament/components/tournament-product-selection";
import {
  saveStaffTournament,
  StaffTournamentError,
  type StaffTournament,
} from "@/features/tournament/api/staff-tournaments";

import {
  StaffBracketSettings,
  bracketSettingsError,
  type BracketSettings,
} from "@/features/tournament/components/staff-bracket-settings";

import {
  DEFAULT_SCORING,
  isScoringSupported,
} from "@/features/brackets/components/scoring-settings";

type FieldLabelKey =
  | "name"
  | "slug"
  | "description"
  | "startsAt"
  | "endsAt"
  | "location"
  | "schedule"
  | "competitorCapacityField"
  | "registrationOpensOn"
  | "registrationClosesOn"
  | "paymentDeadline"
  | "pixKey"
  | "requiredEquipment";

type Field = {
  key: string;
  labelKey: FieldLabelKey;
  type?: string;
  required?: boolean;
  multiline?: boolean;
};

const fields: Field[] = [
  {
    key: "name",
    labelKey: "name",
    required: true,
  },
  {
    key: "slug",
    labelKey: "slug",
  },
  {
    key: "description",
    labelKey: "description",
    multiline: true,
  },
  {
    key: "starts_at",
    labelKey: "startsAt",
    type: "date",
    required: true,
  },
  {
    key: "ends_at",
    labelKey: "endsAt",
    type: "date",
  },
  {
    key: "location",
    labelKey: "location",
  },
  {
    key: "schedule",
    labelKey: "schedule",
    multiline: true,
  },
  {
    key: "competitor_capacity",
    labelKey: "competitorCapacityField",
    type: "number",
  },
  {
    key: "registration_opens_on",
    labelKey: "registrationOpensOn",
    type: "date",
  },
  {
    key: "registration_closes_on",
    labelKey: "registrationClosesOn",
    type: "date",
  },
  {
    key: "payment_due_at",
    labelKey: "paymentDeadline",
    type: "date",
  },
  {
    key: "pix_key",
    labelKey: "pixKey",
  },
  {
    key: "equipment_requirements",
    labelKey: "requiredEquipment",
    multiline: true,
  },
];

function initialValues(event?: StaffTournament): Record<string, string> {
  return Object.fromEntries(
    fields.map(field => {
      const value = event?.[field.key];
      if (value == null) return [field.key, ""];
      if (["starts_at", "ends_at", "payment_due_at"].includes(field.key)) {
        const date = new Date(String(value));
        return [
          field.key,
          new Date(date.getTime() - date.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 10),
        ];
      }
      return [field.key, String(value)];
    }),
  );
}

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
    const validationMessages: [string, FieldLabelKey | "chooseSwissAndRoundRobin" | "onlyCleanScoring" | "selectControlPointsOfThree" | "endDateBeforeStart" | "registrationCloseBeforeOpen"][] = [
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
      const field = fields.find(entry => entry.key === location[location.length - 1]);
      if (field?.key === "slug") return [t("slugHint")];
      return field ? [t(field.labelKey)] : [];
    });
    if (names.length) return t("checkTheseFields", { fields: [...new Set(names)].join(", ") });
    return t("checkFieldsAndDateOrder");
  }
  return generic;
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
  event?: StaffTournament;
  onSaved: (saved: StaffTournament) => void;
  saveSlotId?: string;
}) {
  const { t } = useTranslation("staffTournament");
  const { t: tCommon } = useTranslation("common");
  const { t: tCompetition } = useTranslation("competition");
  const [originalBracketSettings] = useState<BracketSettings | null>(
    () => (event?.bracket_settings as BracketSettings | null | undefined) ?? null,
  );
  const [bracketSettings, setBracketSettings] = useState<BracketSettings | null>(
    originalBracketSettings,
  );
  const competitionSettingsChanged =
    JSON.stringify(bracketSettings) !== JSON.stringify(originalBracketSettings);
  const validateCompetitionSettings = event
    ? competitionSettingsChanged
    : bracketSettings != null;
  const unsupportedScoring = !isScoringSupported(
    bracketSettings?.scoring ?? DEFAULT_SCORING,
  );

  const [originalValues] = useState(() => initialValues(event));
  const [values, setValues] = useState(originalValues);
  const [internal, setInternal] = useState(event?.is_internal ?? false);
  const [closed, setClosed] = useState(event?.is_registration_closed ?? false);
  const [refundsAllowed, setRefundsAllowed] = useState(event?.refunds_allowed ?? false);
  const [selection, setSelection] = useState<OfferingSelection>({
    existing_product_ids: [],
    new_products: [],
  });
  const products = useStaffProducts(userId, undefined, !event);
  const [productError, setProductError] = useState(false);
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
    if (validateCompetitionSettings && unsupportedScoring) {
      setError(tCompetition("unsupportedScoringFull"));
      return;
    }
    if (!event && selection.new_products.some(draft => !validProductDraft(draft))) {
      setProductError(true);
      return;
    }

    setProductError(false);
    const scope = captureSessionScope();
    inFlight.current = true;
    setPending(true);
    setError(null);

    try {
      const payload: Record<string, unknown> = {
        is_internal: internal,
        is_registration_closed: closed,
        refunds_allowed: refundsAllowed,
      };
      for (const field of fields) {
        const value = values[field.key].trim();
        const timestampField = ["starts_at", "ends_at", "payment_due_at"].includes(field.key);
        const time = field.key === "starts_at" ? "00:00:00" : "23:59:59";
        payload[field.key] = !value
          ? null
          : timestampField
            ? event && value === originalValues[field.key]
              ? event[field.key]
              : new Date(`${value}T${time}`).toISOString()
            : field.key === "competitor_capacity"
              ? Number(value)
              : value;
      }
      if (bracketSettings && (!event || competitionSettingsChanged)) {
        payload.bracket_settings = bracketSettings;
      }
      if (!event) {
        payload.existing_product_ids = selection.existing_product_ids;
        payload.new_products = selection.new_products.map(normalizedDraft);
      }
      const saved = await saveStaffTournament(
        userId,
        payload,
        event ? String(event.id) : undefined,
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

  function renderFields(group: Field[]) {
    return (
      <div className="staff-form-grid">
        {group.map(field => (
          <label
            key={field.key}
            className={
              field.multiline || field.key === "name"
                ? "staff-field-wide"
                : undefined
            }
          >
            {t(field.labelKey)}
            {field.multiline ? (
              <textarea
                value={values[field.key]}
                onChange={e => setValues({ ...values, [field.key]: e.target.value })}
              />
            ) : (
              <input
                type={field.type ?? "text"}
                required={field.required}
                min={field.type === "number" ? "0" : undefined}
                value={values[field.key]}
                onChange={e => setValues({ ...values, [field.key]: e.target.value })}
              />
            )}
          </label>
        ))}
      </div>
    );
  }

  return (
    <form
      id={STAFF_TOURNAMENT_FORM_ID}
      className={`staff-tournament-form review-card${event ? " staff-bracket-edit" : ""}`}
      onSubmit={submit}
      onChangeCapture={() => setSaved(false)}
    >
      {/* <p>{t("leaveOptionalFieldsEmpty")}</p> */}

      <p>
        {t("datesUseBrowserTimeZone", { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })}
      </p>

      {event ? (
        <>
          <section className="staff-bracket-panel">
            <h2>{t("administrativeSettings")}</h2>
            {renderFields(fields)}
            <div className="staff-tournament-options">
              <label className="review-check">
                <input
                  type="checkbox"
                  checked={internal}
                  onChange={e => setInternal(e.target.checked)}
                />{" "}
                {t("internalTournament")}
              </label>

              <label className="review-check">
                <input
                  type="checkbox"
                  checked={closed}
                  onChange={e => setClosed(e.target.checked)}
                />{" "}
                {t("registrationClosed")}
              </label>

              <label className="review-check">
                <input
                  type="checkbox"
                  checked={refundsAllowed}
                  disabled={!event}
                  onChange={e => setRefundsAllowed(e.target.checked)}
                />{" "}
                {t("allowRefunds")}
              </label>
            </div>
          </section>

          <StaffBracketSettings
            value={bracketSettings}
            onChange={setBracketSettings}
            disabled={pending}
          />
        </>
      ) : (
        <>
          {renderFields(fields)}

          <div className="staff-bracket-edit">
            <StaffBracketSettings
              value={bracketSettings}
              onChange={setBracketSettings}
              disabled={pending}
            />
          </div>

          <div className="staff-tournament-options">
            <label className="review-check">
              <input
                type="checkbox"
                checked={internal}
                onChange={e => setInternal(e.target.checked)}
              />{" "}
              {t("internalTournament")}
            </label>

            <label className="review-check">
              <input
                type="checkbox"
                checked={closed}
                onChange={e => setClosed(e.target.checked)}
              />{" "}
              {t("registrationClosed")}
            </label>

            <label className="review-check">
              <input
                type="checkbox"
                checked={refundsAllowed}
                disabled={!event}
                onChange={e => setRefundsAllowed(e.target.checked)}
              />{" "}
              {t("allowRefunds")}
            </label>
          </div>
        </>
      )}

      {!event && (
        <section className="staff-bracket-panel" aria-label={t("registrationProducts")}>
          {products.isLoading && (
            <p role="status">
              {t("loadingProducts")}
            </p>
          )}

          {products.isError && (
            <p role="alert">
              {t("couldNotLoadProducts")}{" "}
              <button type="button" onClick={() => void products.refetch()}>
                {tCommon("retry")}
              </button>
            </p>
          )}

          <TournamentProductSelection
            products={products.data ?? []}
            selection={selection}
            onChange={setSelection}
          />

          {productError && (
            <p role="alert">
              {t("enterValidProductDrafts")}
            </p>
          )}
        </section>
      )}

      {error != null && (
        <Toast
          variant="error"
          message={saveErrorMessage(error, t)}
          dismissLabel={t("dismissNotification")}
          onDismiss={() => setError(null)}
          action={!event && error instanceof StaffTournamentError && (error.status === 404 || error.status === 409) ? (
            <button type="button" onClick={() => void products.refetch()}>
              {t("refreshProducts")}
            </button>
          ) : undefined}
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
