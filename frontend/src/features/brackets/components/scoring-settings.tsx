import { useId } from "react";
import { useTranslation } from "react-i18next";
import "@/features/brackets/styles/scoring-settings.css";

export type ScoringMethod =
  | "clean"
  | "subtraction"
  | "afterblow";

export type ControlPointsMode =
  | "unchanged"
  | "add_one"
  | "specific";

export type ControlPointsConfig = {
  mode: ControlPointsMode;
  value: number | null;
};

export const DEFAULT_CONTROL_POINTS: ControlPointsConfig = {
  mode: "specific",
  value: 3,
};

export type ScoringConfig = {
  method: ScoringMethod;
  double_enabled: boolean;
  control_points?: ControlPointsConfig;
};

export const DEFAULT_SCORING: ScoringConfig = {
  method: "clean",
  double_enabled: false,
  control_points: DEFAULT_CONTROL_POINTS,
};

export function isControlPointsSupported(
  control: ControlPointsConfig
): boolean {
  return control.mode === "specific" && control.value === 3;
}

export function isScoringSupported(
  scoring: ScoringConfig
): boolean {
  return (
    scoring.method === "clean" &&
    !scoring.double_enabled &&
    isControlPointsSupported(
      scoring.control_points ?? DEFAULT_CONTROL_POINTS
    )
  );
}

const scoringMethodKeys: Record<ScoringMethod, "cleanHit" | "subtraction" | "afterblow"> = {
  clean: "cleanHit",
  subtraction: "subtraction",
  afterblow: "afterblow",
};

const controlModeKeys: Record<ControlPointsMode, "controlUnchanged" | "controlAddOne" | "controlSpecific"> = {
  unchanged: "controlUnchanged",
  add_one: "controlAddOne",
  specific: "controlSpecific",
};

type Props = {
  value: ScoringConfig;
  onChange: (value: ScoringConfig) => void;
  disabled?: boolean;
};

export function ScoringSettings({
  value,
  onChange,
  disabled = false,
}: Props) {
  const { t } = useTranslation("competition");
  const groupId = useId();

  const unsupportedMethod =
    value.method !== "clean" || value.double_enabled;

  const control =
    value.control_points ?? DEFAULT_CONTROL_POINTS;

  const unsupportedControl =
    !isControlPointsSupported(control);

  return (
    <fieldset
      className="scoring-settings"
      disabled={disabled}
    >
      <legend>{t("scoringCalculation")}</legend>

      <p className="scoring-hint">
        {t("selectScoringMethod")}
      </p>

      <div className="scoring-options">
        {(["clean", "subtraction", "afterblow"] as const).map((method) => (
          <label
            key={method}
            className={`scoring-option ${
              value.method === method ? "selected" : ""
            }`}
          >
            <input
              required
              type="radio"
              name={`${groupId}-scoring-method`}
              value={method}
              checked={value.method === method}
              onChange={() =>
                onChange({
                  ...value,
                  method,
                })
              }
            />

            <span>{t(scoringMethodKeys[method])}</span>
          </label>
        ))}
      </div>

      <div className="scoring-divider" />

      <label
        className={`scoring-option scoring-double ${
          value.double_enabled ? "selected" : ""
        }`}
      >
        <input
          type="checkbox"
          checked={value.double_enabled}
          onChange={(event) =>
            onChange({
              ...value,
              double_enabled: event.target.checked,
            })
          }
        />

        <div>
          <strong>Double</strong>

          <small>
            {t("enableSimultaneousHits")}
          </small>
        </div>
      </label>

      <p className="scoring-hint">
        {t("doubleIndependent")}
      </p>

      {unsupportedMethod && (
        <div className="scoring-warning" role="alert">
          <strong>
            {t("scoringNotImplemented")}
          </strong>

          <p>
            {t("onlyCleanHitAvailable")}
          </p>
        </div>
      )}

      <div className="scoring-divider" />

      {/* Control points */}

      <div
        className="scoring-control"
        role="group"
        aria-labelledby={`${groupId}-control-title`}
      >
        <strong id={`${groupId}-control-title`}>
          {t("controlPoints")}
        </strong>

        <div className="scoring-options scoring-control-options">
          {(["unchanged", "add_one", "specific"] as const).map((mode) => {
            const selected = control.mode === mode;

            const showValue =
              mode === "specific" && selected;

            return (
              <div
                key={mode}
                className="scoring-control-card"
              >
                <label
                  className={`scoring-option ${
                    selected ? "selected" : ""
                  } ${
                    showValue ? "scoring-has-value" : ""
                  }`}
                >
                  <input
                    required
                    type="radio"
                    name={`${groupId}-control-mode`}
                    value={mode}
                    checked={selected}
                    onChange={() =>
                      onChange({
                        ...value,
                        control_points: {
                          ...control,
                          mode,
                        },
                      })
                    }
                  />

                  <span>{t(controlModeKeys[mode])}</span>
                </label>

                {showValue && (
                  <input
                    className="scoring-control-number"
                    aria-label={t("specificControlPointValue")}
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={control.value ?? ""}
                    onChange={(event) => {
                      const next = event.target.valueAsNumber;

                      onChange({
                        ...value,
                        control_points: {
                          ...control,
                          value: Number.isFinite(next)
                            ? next
                            : null,
                        },
                      });
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>

        {unsupportedControl && (
          <div className="scoring-warning" role="alert">
            <strong>
              {t("controlPointsNotImplemented")}
            </strong>

            <p>
              {t("selectSpecificValueThree")}
            </p>
          </div>
        )}
      </div>
    </fieldset>
  );
}
