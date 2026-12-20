import { useState, type FormEvent } from "react";
import "@/features/brackets/styles/tournament-create.css";
import {
  ArenaSettings,
  type ArenaDefinition,
} from "@/features/brackets/components/arena-settings";
import {
  ScoringSettings,
  DEFAULT_SCORING,
  isScoringSupported,
  UNSUPPORTED_SCORING_MESSAGE,
  type ScoringConfig,
} from "@/features/brackets/components/scoring-settings";

/* =====================================================
   MODALIDADES
   ===================================================== */

const modalities = [
  ["longsword", "Espada longa"],
  ["sabre", "Sabre"],
  ["rapier", "Rapieira"],
  ["rapier_dagger", "Rapieira e adaga"],
  ["singlestick", "Singlestick"],
  ["sword_buckler", "Espada e broquel"],
  ["sidesword", "Espada de lado"],
] as const;


/* =====================================================
   FORMATOS DA COMPETIÇÃO
   ===================================================== */

const formats = [
  ["round_robin", "Todos contra todos"],
  ["double_elimination", "Eliminação dupla"],
  ["single_elimination", "Mata-mata"],
  ["swiss", "Sistema suíço"],
] as const;


/* =====================================================
   TYPES
   ===================================================== */

type Modality = typeof modalities[number][0];

type Format = typeof formats[number][0];

type Region = "limbs" | "torso" | "head";

type Points = Record<Region, number>;

type DocumentKey =
  | "cover"
  | "schedule"
  | "ruleset"
  | "gear_requirements"
  | "tournament_terms"
  | "visitor_manual";


const regions: [Region, string][] = [
  ["limbs", "Membros"],
  ["torso", "Tronco"],
  ["head", "Cabeça"],
];


const documents: [DocumentKey, string, string][] = [
  ["cover", "Capa do torneio", "image/png"],
  ["schedule", "Cronograma", "image/png"],
  ["ruleset", "Regulamento técnico", "application/pdf"],
  [
    "gear_requirements",
    "Requisitos de equipamento",
    "application/pdf",
  ],
  [
    "tournament_terms",
    "Termos e condições do torneio",
    "application/pdf",
  ],
  ["visitor_manual", "Manual do visitante da cidade", "application/pdf"],
];


export type TournamentDraft = {
  name: string;
  description: string;

  starts_on: string;
  ends_on: string;

  competitor_capacity: number;

  modalities: {
    modality: Modality;
    points: Points;
    match_time_limit_seconds: number;
  }[];

  pool_format: Format | "none";
  elimination_format: Format;

  documents: Partial<Record<DocumentKey, File>>;
  scoring: ScoringConfig;
  arenas: ArenaDefinition[];
};


type Props = {
  onSubmit: (draft: TournamentDraft) => Promise<void>;
  onCancel: () => void;
};


/* =====================================================
   COMPONENT
   ===================================================== */

export function TournamentCreateForm({
  onSubmit,
  onCancel,
}: Props) {

  const [scoring, setScoring] =
    useState<ScoringConfig>({
        ...DEFAULT_SCORING,
  });

const unsupportedScoring =
  !isScoringSupported(scoring);

  const [arenas, setArenas] = useState<ArenaDefinition[]>([]);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  const [capacity, setCapacity] = useState("");

  const [selected, setSelected] = useState<
    Partial<Record<Modality, Points>>
  >({});

  const [timeLimits, setTimeLimits] = useState<Partial<Record<Modality, string>>>({});

  const [files, setFiles] = useState<
    Partial<Record<DocumentKey, File>>
  >({});

  const [pool, setPool] = useState<Format | "none">("swiss");
  const [elim, setElim] = useState<Format>("round_robin");

  const unsupportedFormat = pool !== "swiss" || elim !== "round_robin";

  const [error, setError] = useState("");

  const [saving, setSaving] = useState(false);


  /* ===================================================
     SELEÇÃO DE MODALIDADES
     =================================================== */

  function toggle(id: Modality, checked: boolean) {
    setSelected((old) => {
      const next = { ...old };

      if (checked) {
        next[id] = {
          limbs: 1,
          torso: 2,
          head: 3,
        };
      } else {
        delete next[id];
      }

      return next;
    });
  }


  function updatePoints(
    modality: Modality,
    region: Region,
    value: number
  ) {
    setSelected((old) => {
      const current = old[modality];

      if (!current) return old;

      return {
        ...old,
        [modality]: {
          ...current,
          [region]: value,
        },
      };
    });
  }


  /* ===================================================
     SELEÇÃO DE ARQUIVOS
     =================================================== */

  function updateFile(
    key: DocumentKey,
    file?: File
  ) {
    setFiles((old) => {
      const next = { ...old };

      if (file) {
        next[key] = file;
      } else {
        delete next[key];
      }

      return next;
    });
  }


  /* ===================================================
     SALVAMENTO
     =================================================== */

  async function submit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) return;

    setError("");

    if (unsupportedScoring) {
      setError(UNSUPPORTED_SCORING_MESSAGE);
      return;
    }

    if (unsupportedFormat) {
      setError(
        "Formato de competição ainda não implementado. " +
        "Selecione o sistema suíço em ambas as fases."
      );
      return;
    }

    const participantCapacity = Number(capacity);

    if (!name.trim()) {
      setError("Informe o nome do torneio.");
      return;
    }

    if (!description.trim()) {
      setError("Informe a descrição do torneio.");
      return;
    }

    if (!start || !end) {
      setError("Informe as datas do torneio.");
      return;
    }

    if (end < start) {
      setError(
        "A data de término não pode ser anterior à data de início."
      );
      return;
    }

    if (
      !Number.isSafeInteger(participantCapacity) ||
      participantCapacity < 1
    ) {
      setError("Informe uma capacidade válida.");
      return;
    }

    const chosen = modalities.flatMap(([id]) => {
      const points = selected[id];

      return points
        ? [{ modality: id, points, match_time_limit_seconds: Number(timeLimits[id] ?? "180") }]
        : [];
    });

    if (!chosen.length) {
      setError("Selecione pelo menos uma modalidade.");
      return;
    }

    if (
      chosen.some(({ points }) =>
        Object.values(points).every((p) => p === 0)
      )
    ) {
      setError(
        "Cada modalidade deve ter ao menos uma região com pontuação positiva."
      );
      return;
    }

    if (chosen.some(({ match_time_limit_seconds }) => !Number.isSafeInteger(match_time_limit_seconds) || match_time_limit_seconds < 1)) {
      setError("Informe uma duração válida para cada modalidade.");
      return;
    }

    setSaving(true);

    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim(),

        starts_on: start,
        ends_on: end,

        competitor_capacity: participantCapacity,

        modalities: chosen,
        
        scoring,
        arenas,

        pool_format: pool,
        elimination_format: elim,

        documents: files,
      });

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível criar o torneio."
      );

    } finally {
      setSaving(false);
    }
  }


  /* ===================================================
     INTERFACE
     =================================================== */

  return (
    <main className="tournament-create">

      <div className="tc-container">

        <header>
          <span className="tc-kicker">
            Administração / Torneios
          </span>

          <h1>Criar torneio</h1>

          <p>
            Configure as modalidades, a documentação
            e o formato da competição.
          </p>
        </header>


        <form onSubmit={submit}>

          <fieldset
            disabled={saving}
            className="tc-body"
          >

            {/* INFORMAÇÕES GERAIS */}

            <section className="tc-panel">

              <h2>Informações gerais</h2>

              <label>
                Nome do torneio

                <input
                  required
                  type="text"
                  maxLength={200}
                  placeholder="Ex.: Monomachia 2027"
                  value={name}
                  onChange={(e) =>
                    setName(e.target.value)
                  }
                />
              </label>


              <label>
                Descrição

                <textarea
                  required
                  rows={5}
                  placeholder="Descreva o torneio..."
                  value={description}
                  onChange={(e) =>
                    setDescription(e.target.value)
                  }
                />
              </label>


              <div className="tc-grid">

                <label>
                  Data de início

                  <input
                    required
                    type="date"
                    value={start}
                    onChange={(e) =>
                      setStart(e.target.value)
                    }
                  />
                </label>

                <label>
                  Data de término

                  <input
                    required
                    type="date"
                    min={start || undefined}
                    value={end}
                    onChange={(e) =>
                      setEnd(e.target.value)
                    }
                  />
                </label>

              </div>


              <label>
                Capacidade máxima de participantes

                <input
                  required
                  type="number"
                  min={1}
                  step={1}
                  placeholder="Ex.: 100"
                  value={capacity}
                  onChange={(e) =>
                    setCapacity(e.target.value)
                  }
                />
              </label>

            </section>


            {/* MODALIDADES E PONTUAÇÃO */}

            <section className="tc-panel">

              <h2>Modalidades e pontuação</h2>

              <p className="tc-hint">
                Selecione as modalidades que serão
                disputadas no torneio.
              </p>

              <details className="tc-dropdown">

                <summary>
                  Selecionar modalidades
                  ({Object.keys(selected).length})
                </summary>

                {modalities.map(([id, label]) => (

                  <div
                    className="tc-modality"
                    key={id}
                  >

                    <label className="tc-option">

                      <input
                        type="checkbox"
                        checked={!!selected[id]}
                        onChange={(e) =>
                          toggle(id, e.target.checked)
                        }
                      />

                      {label}

                    </label>


                    {selected[id] && (

                      <div className="tc-grid tc-points">
                        <label>
                          Duração da luta (segundos)
                          <input type="number" min={1} step={1} required value={timeLimits[id] ?? "180"}
                            onChange={(event) => setTimeLimits(old => ({ ...old, [id]: event.target.value }))} />
                        </label>

                        {regions.map(([region, title]) => (

                          <label key={region}>

                            {title}

                            <select
                              value={
                                selected[id]![region]
                              }
                              onChange={(e) =>
                                updatePoints(
                                  id,
                                  region,
                                  Number(e.target.value)
                                )
                              }
                            >

                              {[0, 1, 2, 3].map((p) => (

                                <option
                                  key={p}
                                  value={p}
                                >
                                  {p}
                                </option>

                              ))}

                            </select>

                          </label>

                        ))}

                      </div>

                    )}

                  </div>

                ))}

              </details>

              <p className="tc-hint">
                0 indica que a região não concede pontos.
              </p>

              

            </section>

            {/* CÁLCULO DE PONTUAÇÃO */}

            <section className="tc-panel">
            <ScoringSettings
                value={scoring}
                onChange={setScoring}
                disabled={saving}
            />
            </section>

            {/* ARENAS */}

            <section className="tc-panel">
              <ArenaSettings
                value={arenas}
                onChange={setArenas}
                disabled={saving}
              />
            </section>

            {/* CRONOGRAMA E DOCUMENTOS */}

            <section className="tc-panel">

              <h2>Identidade visual, Cronograma, e documentação</h2>

              {documents.map(([key, label, mime]) => (

                <label
                  className="tc-file"
                  key={key}
                >

                  {label}

                  <small>
                    {mime === "image/png"
                      ? "Imagem PNG"
                      : "Documento PDF"}
                    {" — Máximo de 10 MiB"}
                  </small>

                  <input
                    type="file"
                    accept={
                      mime === "image/png"
                        ? ".png,image/png"
                        : ".pdf,application/pdf"
                    }
                    onChange={(e) => {

                      const file =
                        e.target.files?.[0];

                      if (!file) {
                        updateFile(key);
                        return;
                      }

                      if (
                        file.type !== mime ||
                        !file.size
                      ) {
                        e.target.value = "";

                        updateFile(key);

                        setError(
                          `Formato de arquivo inválido: ${label}.`
                        );

                        return;
                      }

                      if (
                        file.size > 10 * 1024 * 1024
                      ) {
                        e.target.value = "";

                        updateFile(key);

                        setError(
                          `${label}: o arquivo deve possuir até 10 MiB.`
                        );

                        return;
                      }

                      setError("");

                      updateFile(key, file);

                    }}
                  />

                  {files[key] && (
                    <small className="tc-hint">
                      Arquivo selecionado:{" "}
                      {files[key]?.name}
                    </small>
                  )}

                </label>

              ))}

            </section>


            {/* FORMATO DA COMPETIÇÃO */}

            <section className="tc-panel">

              <h2>Formato da competição</h2>

              <p className="tc-hint">
                Selecione o sistema de chaveamento utilizado em cada fase.
              </p>

              <div className="tc-grid tc-competition-grid">

                {/* FASE DE GRUPOS */}

                <fieldset className="tc-formats">

                  <legend>Fase de grupos</legend>

                  <label className="tc-option">

                    <input
                      type="radio"
                      name="pool"
                      value="none"
                      checked={pool === "none"}
                      onChange={() => setPool("none")}
                    />

                    <span>Sem fase de grupos</span>

                  </label>

                  {formats.map(([id, label]) => (

                    <label
                      className="tc-option"
                      key={id}
                    >

                      <input
                        type="radio"
                        name="pool"
                        value={id}
                        checked={pool === id}
                        onChange={() => setPool(id)}
                      />

                      <span>{label}</span>

                    </label>

                  ))}

                </fieldset>


                {/* FASE ELIMINATÓRIA */}

                <fieldset className="tc-formats">

                  <legend>Fase eliminatória / final</legend>

                  {formats.map(([id, label]) => (

                    <label
                      className="tc-option"
                      key={id}
                    >

                      <input
                        type="radio"
                        name="elim"
                        value={id}
                        checked={elim === id}
                        onChange={() => setElim(id)}
                      />

                      <span>{label}</span>

                    </label>

                  ))}

                </fieldset>

              </div>


              {/* AVISO DE FORMATO NÃO IMPLEMENTADO */}

             {unsupportedFormat && (
                <div className="tc-format-warning" role="alert">
                    <strong>
                    Formato de competição ainda não implementado
                    </strong>

                    <p>
                    Atualmente, apenas está disponível o sistema suíço para a
                    fase de grupos e todos contra todos nas eliminatórias/finais.
                    Os demais formatos serão disponibilizados em futuras atualizações.
                    </p>

                    <p>
                    Selecione <b>Sistema suíço</b> na fase de grupos e
                    <b> Todos contra todos</b> na fase eliminatória para continuar.
                    </p>
                </div>
                )}

            </section>


            {/* ERROS */}

            {error && (

              <p
                className="tc-error"
                role="alert"
              >
                {error}
              </p>

            )}


            {/* BOTÕES */}

            <div className="tc-actions">

              <button
                type="button"
                onClick={onCancel}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="tc-primary"
                disabled={
                  saving ||
                  unsupportedFormat ||
                  unsupportedScoring
                }
                title={
                  unsupportedScoring
                    ? UNSUPPORTED_SCORING_MESSAGE
                    : undefined
                }
              >
                {saving
                  ? "Salvando..."
                  : "Criar torneio"}
              </button>

            </div>

          </fieldset>

        </form>

      </div>

    </main>
  );
}