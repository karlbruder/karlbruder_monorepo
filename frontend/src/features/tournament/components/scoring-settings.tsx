import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { BracketControlPointsMode, BracketScoring, BracketScoringMethod } from "@/features/tournament/types/bracket-settings";
import { DEFAULT_CONTROL_POINTS, isControlPointsSupported } from "@/features/tournament/utils/staff-bracket-scoring";
import "@/features/tournament/components/scoring-settings.css";

const scoringMethodKeys: Record<BracketScoringMethod, "cleanHit" | "subtraction" | "afterblow"> = {
  clean: "cleanHit",
  subtraction: "subtraction",
  afterblow: "afterblow",
};

const controlModeKeys: Record<BracketControlPointsMode, "controlUnchanged" | "controlAddOne" | "controlSpecific"> = {
  unchanged: "controlUnchanged",
  add_one: "controlAddOne",
  specific: "controlSpecific",
};

type Props = {
  value: BracketScoring;
  onChange: (value: BracketScoring) => void;
  disabled?: boolean;
  showControl?: boolean;
};

export function ScoringSettings({
  value,
  onChange,
  disabled = false,
  showControl = true,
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

      {showControl && <>
      <div className="scoring-divider" />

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
      </>}
    </fieldset>
  );
}
