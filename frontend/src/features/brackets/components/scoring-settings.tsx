import { useId } from "react";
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

export const UNSUPPORTED_SCORING_MESSAGE =
  "Sistema de pontuação ainda não implementado. " +
  "Atualmente, apenas Ponto limpo, sem Double, e Pontos de Controle com valor específico 3 estão disponíveis.";

const scoringMethods: {
  id: ScoringMethod;
  label: string;
}[] = [
  {
    id: "clean",
    label: "Ponto limpo",
  },
  {
    id: "subtraction",
    label: "Subtração",
  },
  {
    id: "afterblow",
    label: "After",
  },
];

const controlModes: {
  id: ControlPointsMode;
  label: string;
}[] = [
  {
    id: "unchanged",
    label: "Não muda pontuação",
  },
  {
    id: "add_one",
    label: "Adiciona um ponto",
  },
  {
    id: "specific",
    label: "Valor específico",
  },
];

type Props = {
  value: ScoringConfig;
  onChange: (value: ScoringConfig) => void;
  disabled?: boolean;
  en?: boolean;
};

export function ScoringSettings({
  value,
  onChange,
  disabled = false,
  en = false,
}: Props) {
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
      <legend>{en ? "Scoring calculation" : "Cálculo de pontuação"}</legend>

      <p className="scoring-hint">
        {en ? "Select the method used to calculate points for each bound." : "Selecione o método utilizado para calcular os pontos de cada assalto."}
      </p>

      <div className="scoring-options">
        {scoringMethods.map((method) => (
          <label
            key={method.id}
            className={`scoring-option ${
              value.method === method.id ? "selected" : ""
            }`}
          >
            <input
              required
              type="radio"
              name={`${groupId}-scoring-method`}
              value={method.id}
              checked={value.method === method.id}
              onChange={() =>
                onChange({
                  ...value,
                  method: method.id,
                })
              }
            />

            <span>{en ? ({ clean: "Clean hit", subtraction: "Subtraction", afterblow: "Afterblow" } as const)[method.id] : method.label}</span>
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
            {en ? "Enable scoring for simultaneous hits." : "Habilitar pontuação em golpes simultâneos."}
          </small>
        </div>
      </label>

      <p className="scoring-hint">
        {en ? "Double can be enabled independently of the selected method." : "O Double pode ser habilitado independentemente do método selecionado."}
      </p>

      {unsupportedMethod && (
        <div className="scoring-warning" role="alert">
          <strong>
            {en ? "Scoring system not yet implemented" : "Sistema de pontuação ainda não implementado"}
          </strong>

          <p>
            {en ? "Only clean-hit scoring without doubles is currently available." : "Atualmente, apenas o método Ponto limpo, sem Double, está disponível."}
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
          {en ? "Control points" : "Pontos de Controle"}
        </strong>

        <div className="scoring-options scoring-control-options">
          {controlModes.map((mode) => {
            const selected = control.mode === mode.id;

            const showValue =
              mode.id === "specific" && selected;

            return (
              <div
                key={mode.id}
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
                    value={mode.id}
                    checked={selected}
                    onChange={() =>
                      onChange({
                        ...value,
                        control_points: {
                          ...control,
                          mode: mode.id,
                        },
                      })
                    }
                  />

                  <span>{en ? ({ unchanged: "No change to score", add_one: "Add one point", specific: "Specific value" } as const)[mode.id] : mode.label}</span>
                </label>

                {showValue && (
                  <input
                    className="scoring-control-number"
                    aria-label={en ? "Specific control point value" : "Valor específico dos pontos de controle"}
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
              {en ? "Control points not yet implemented" : "Pontos de Controle ainda não implementados"}
            </strong>

            <p>
              {en ? "Select Specific value and enter 3 to continue." : "Selecione Valor específico e informe 3 para continuar."}
            </p>
          </div>
        )}
      </div>
    </fieldset>
  );
}
