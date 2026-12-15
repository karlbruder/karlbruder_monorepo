import { useId } from "react";
import "../styles/scoring-settings.css";

export type ScoringMethod =
  | "clean"
  | "subtraction"
  | "afterblow";

export type ScoringConfig = {
  method: ScoringMethod;
  double_enabled: boolean;
};

export const DEFAULT_SCORING: ScoringConfig = {
  method: "clean",
  double_enabled: false,
};

export function isScoringSupported(
  scoring: ScoringConfig
): boolean {
  return (
    scoring.method === "clean" &&
    !scoring.double_enabled
  );
}

export const UNSUPPORTED_SCORING_MESSAGE =
  "Sistema de pontuação ainda não implementado. " +
  "Atualmente, apenas Ponto limpo, sem Double, está disponível.";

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
  const unsupported = !isScoringSupported(value);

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
              value.method === method.id
                ? "selected"
                : ""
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

          {unsupported && (
  <div className="scoring-warning" role="alert">
    <strong>
      Sistema de pontuação ainda não implementado
    </strong>

    <p>
      Atualmente, apenas o método Ponto limpo,
      sem Double, está disponível.
    </p>

    <p>
      As demais configurações serão implementadas
      em futuras atualizações.
    </p>
  </div>
)}

      {/* {unsupported ? (
  <div className="scoring-warning" role="alert">
    <strong>
      Sistema de pontuação ainda não implementado
    </strong>

    <p>
      Atualmente, apenas o método Ponto limpo,
      sem Double, está disponível.
    </p>

    <p>
      As demais configurações serão implementadas
      em futuras atualizações.
    </p>
  </div>
) : (
  <div className="scoring-available">
    ✓ Sistema de pontuação disponível.
  </div>
)
} */}
    </fieldset>
  );
}