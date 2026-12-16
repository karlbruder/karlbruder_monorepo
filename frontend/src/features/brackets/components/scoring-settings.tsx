import { useId } from "react";
import "../styles/scoring-settings.css";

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
};

export function ScoringSettings({
  value,
  onChange,
  disabled = false,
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
      <legend>Cálculo de pontuação</legend>

      <p className="scoring-hint">
        Selecione o método utilizado para calcular
        os pontos de cada assalto.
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

            <span>{method.label}</span>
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
            Habilitar pontuação em golpes simultâneos.
          </small>
        </div>
      </label>

      <p className="scoring-hint">
        O Double pode ser habilitado independentemente
        do método selecionado.
      </p>

      {unsupportedMethod && (
        <div className="scoring-warning" role="alert">
          <strong>
            Sistema de pontuação ainda não implementado
          </strong>

          <p>
            Atualmente, apenas o método Ponto limpo,
            sem Double, está disponível.
          </p>
        </div>
      )}

      <div className="scoring-divider" />

      {/* Pontos de Controle */}

      <div
        className="scoring-control"
        role="group"
        aria-labelledby={`${groupId}-control-title`}
      >
        <strong id={`${groupId}-control-title`}>
          Pontos de Controle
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

                  <span>{mode.label}</span>
                </label>

                {showValue && (
                  <input
                    className="scoring-control-number"
                    aria-label="Valor específico dos pontos de controle"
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
              Pontos de Controle ainda não implementados
            </strong>

            <p>
              Selecione Valor específico e informe 3
              para continuar.
            </p>
          </div>
        )}
      </div>
    </fieldset>
  );
}
