import { useContext, useState, type FormEvent, type ReactNode } from "react";
import "@/features/brackets/styles/tournament-create.css";
import { LanguageContext } from "@/hooks/use-language";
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
   DISCIPLINES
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
   COMPETITION FORMATS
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
  | "ruleset";


const regions: [Region, string][] = [
  ["limbs", "Membros"],
  ["torso", "Tronco"],
  ["head", "Cabeça"],
];


const documents: [DocumentKey, string, string][] = [
  ["cover", "Capa do torneio", "image/png"],
  ["ruleset", "Regulamento técnico", "application/pdf"],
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

  registration_opens_on: string;
  registration_closes_on: string;
  is_internal: boolean;
  is_registration_closed: boolean;
};


type Props = {
  onSubmit: (draft: TournamentDraft) => Promise<void>;
  onCancel: () => void;
  children?: ReactNode;
};


/* =====================================================
   COMPONENT
   ===================================================== */

export function TournamentCreateForm({
  onSubmit,
  onCancel,
  children,
}: Props) {
  const en = useContext(LanguageContext)?.language === "en";
  const translations: Record<string, string> = {
    "Espada longa": "Longsword", "Rapieira": "Rapier", "Rapieira e adaga": "Rapier and dagger",
    "Espada e broquel": "Sword and buckler", "Espada de lado": "Sidesword",
    "Todos contra todos": "Round robin", "Eliminação dupla": "Double elimination", "Mata-mata": "Single elimination", "Sistema suíço": "Swiss system",
    "Membros": "Limbs", "Tronco": "Torso", "Cabeça": "Head", "Capa do torneio": "Tournament cover", "Cronograma": "Schedule",
    "Regulamento técnico": "Technical rules", "Requisitos de equipamento": "Equipment requirements", "Termos e condições do torneio": "Tournament terms and conditions", "Manual do visitante da cidade": "City visitor guide",
  };
  const t = (value: string) => en ? (translations[value] ?? value) : value;
  const unsupportedScoringMessage = en ? "Only clean-hit scoring without doubles and control points with a value of 3 are available." : UNSUPPORTED_SCORING_MESSAGE;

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
  const [registrationOpens, setRegistrationOpens] = useState("");
  const [registrationCloses, setRegistrationCloses] = useState("");
  const [internal, setInternal] = useState(false);
  const [registrationClosed, setRegistrationClosed] = useState(false);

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
     DISCIPLINE SELECTION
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
     FILE SELECTION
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
     SAVING
     =================================================== */

  async function submit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) return;

    setError("");

    if (unsupportedScoring) {
      setError(unsupportedScoringMessage);
      return;
    }

    if (unsupportedFormat) {
      setError(
        en ? "Select Swiss qualification and round-robin finals." : "Formato de competição ainda não implementado. Selecione Sistema suíço na fase classificatória e Todos contra todos na fase final."
      );
      return;
    }

    const participantCapacity = Number(capacity);

    if (!name.trim()) {
      setError(en ? "Enter the tournament name." : "Informe o nome do torneio.");
      return;
    }

    if (!description.trim()) {
      setError(en ? "Enter the tournament description." : "Informe a descrição do torneio.");
      return;
    }

    if (!start || !end) {
      setError(en ? "Enter the tournament dates." : "Informe as datas do torneio.");
      return;
    }

    if (end < start) {
      setError(
        en ? "The end date cannot be before the start date." : "A data de término não pode ser anterior à data de início."
      );
      return;
    }

    if (
      registrationOpens
      && registrationCloses
      && registrationCloses < registrationOpens
    ) {
      setError(
        en
          ? "Registration cannot close before it opens."
          : "O encerramento das inscrições não pode ser anterior à abertura."
      );
      return;
    }

    if (
      !Number.isSafeInteger(participantCapacity) ||
      participantCapacity < 1
    ) {
      setError(en ? "Enter a valid capacity." : "Informe uma capacidade válida.");
      return;
    }

    const chosen = modalities.flatMap(([id]) => {
      const points = selected[id];

      return points
        ? [{ modality: id, points, match_time_limit_seconds: Number(timeLimits[id] ?? "180") }]
        : [];
    });

    if (!chosen.length) {
      setError(en ? "Select at least one discipline." : "Selecione pelo menos uma modalidade.");
      return;
    }

    if (
      chosen.some(({ points }) =>
        Object.values(points).every((p) => p === 0)
      )
    ) {
      setError(
        en ? "Each discipline must award points for at least one region." : "Cada modalidade deve ter ao menos uma região com pontuação positiva."
      );
      return;
    }

    if (chosen.some(({ match_time_limit_seconds }) => !Number.isSafeInteger(match_time_limit_seconds) || match_time_limit_seconds < 1)) {
      setError(en ? "Enter a valid match duration for each discipline." : "Informe uma duração válida para cada modalidade.");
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

        registration_opens_on: registrationOpens,
        registration_closes_on: registrationCloses,
        is_internal: internal,
        is_registration_closed: registrationClosed,
      });

    } catch (error) {
      const messages: Record<string, [string, string]> = {
        access_denied: ["Access denied. Sign in with a staff account.", "Acesso negado. Entre com uma conta da equipe."],
        invalid_file_size: ["Each file must be nonempty and at most 10 MiB.", "Cada arquivo deve ter conteúdo e possuir até 10 MiB."],
        invalid_file_name: ["File names must have at most 255 characters.", "O nome do arquivo deve ter até 255 caracteres."],
        invalid_products: ["Enter a name, description and valid BRL price for each product.", "Informe nome, descrição e preço em BRL válido para cada produto."],
        product_unavailable: ["A selected product is no longer available. Refresh the products and revise your selection.", "Um produto selecionado não está mais disponível. Atualize os produtos e revise sua seleção."],
        unsupported_competition_format: ["Choose Swiss qualification and round-robin finals.", "Selecione Sistema suíço na fase classificatória e Todos contra todos na fase final."],
        unsupported_scoring_method: ["Only clean scoring without doubles is available.", "Apenas Ponto limpo, sem Double, está disponível."],
        unsupported_control_points: ["Select a specific control point value of 3.", "Selecione o valor específico de 3 pontos de controle."],
      };
      const code = error instanceof Error ? error.message : "";
      setError(messages[code]?.[en ? 0 : 1] ?? (en ? "Could not create the tournament. Check the fields and try again." : "Não foi possível criar o torneio. Confira os campos e tente novamente."));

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
            {en ? "Administration / Tournaments" : "Administração / Torneios"}
          </span>

          <h1>{en ? "Create tournament" : "Criar torneio"}</h1>

          <p>
            {en ? "Configure disciplines, documents and competition format." : "Configure as modalidades, a documentação e o formato da competição."}
          </p>
        </header>


        <form onSubmit={submit}>

          <fieldset
            disabled={saving}
            className="tc-body"
          >

            {/* GENERAL INFORMATION */}

            <section className="tc-panel">

              <h2>{en ? "General information" : "Informações gerais"}</h2>

              <label>
                {en ? "Tournament name" : "Nome do torneio"}

                <input
                  required
                  type="text"
                  maxLength={200}
                  placeholder={en ? "e.g. Monomachia 2027" : "Ex.: Monomachia 2027"}
                  value={name}
                  onChange={(e) =>
                    setName(e.target.value)
                  }
                />
              </label>


              <label>
                {en ? "Description" : "Descrição"}

                <textarea
                  required
                  rows={5}
                  placeholder={en ? "Describe the tournament..." : "Descreva o torneio..."}
                  value={description}
                  onChange={(e) =>
                    setDescription(e.target.value)
                  }
                />
              </label>


              <div className="tc-grid">

                <label>
                  {en ? "Start date" : "Data de início"}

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
                  {en ? "End date" : "Data de término"}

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
                {en ? "Maximum participant capacity" : "Capacidade máxima de participantes"}

                <input
                  required
                  type="number"
                  min={1}
                  step={1}
                  placeholder={en ? "e.g. 100" : "Ex.: 100"}
                  value={capacity}
                  onChange={(e) =>
                    setCapacity(e.target.value)
                  }
                />
              </label>

              <div className="tc-grid">
                <label>
                  {en ? "Registration opens" : "Abertura das inscrições"}
                  <input
                    type="date"
                    value={registrationOpens}
                    onChange={(e) => setRegistrationOpens(e.target.value)}
                  />
                </label>

                <label>
                  {en ? "Registration closes" : "Encerramento das inscrições"}
                  <input
                    type="date"
                    min={registrationOpens || undefined}
                    value={registrationCloses}
                    onChange={(e) => setRegistrationCloses(e.target.value)}
                  />
                </label>
              </div>

              <label className="tc-option">
                <input
                  type="checkbox"
                  checked={internal}
                  onChange={(e) => setInternal(e.target.checked)}
                />
                <span>{en ? "Internal tournament" : "Torneio interno"}</span>
              </label>

              <label className="tc-option">
                <input
                  type="checkbox"
                  checked={registrationClosed}
                  onChange={(e) => setRegistrationClosed(e.target.checked)}
                />
                <span>{en ? "Registration closed" : "Inscrições encerradas"}</span>
              </label>

            </section>


            {/* DISCIPLINES AND SCORING */}

            <section className="tc-panel">

              <h2>{en ? "Disciplines and scoring" : "Modalidades e pontuação"}</h2>

              <p className="tc-hint">
                {en ? "Select the disciplines for the tournament." : "Selecione as modalidades que serão disputadas no torneio."}
              </p>

              <details className="tc-dropdown">

                <summary>
                  {en ? "Select disciplines" : "Selecionar modalidades"}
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

                      {t(label)}

                    </label>


                    {selected[id] && (

                      <div className="tc-grid tc-points">
                        <label>
                          {en ? "Match duration (seconds)" : "Duração da luta (segundos)"}
                          <input type="number" min={1} step={1} required value={timeLimits[id] ?? "180"}
                            onChange={(event) => setTimeLimits(old => ({ ...old, [id]: event.target.value }))} />
                        </label>

                        {regions.map(([region, title]) => (

                          <label key={region}>

                            {t(title)}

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
                {en ? "0 means no points are awarded for that region." : "0 indica que a região não concede pontos."}
              </p>

              

            </section>

            {/* SCORING CALCULATION */}

            <section className="tc-panel">
            <ScoringSettings
                en={en}
                value={scoring}
                onChange={setScoring}
                disabled={saving}
            />
            </section>

            {/* ARENAS */}

            <section className="tc-panel">
              <ArenaSettings
                en={en}
                value={arenas}
                onChange={setArenas}
                disabled={saving}
              />
            </section>

            {/* SCHEDULE AND DOCUMENTS */}

            <section className="tc-panel">

              <h2>{en ? "Cover and rules" : "Capa e regulamento"}</h2>

              {documents.map(([key, label, mime]) => (

                <label
                  className="tc-file"
                  key={key}
                >

                  {t(label)}

                  <small>
                    {mime === "image/png"
                      ? (en ? "PNG image" : "Imagem PNG")
                      : (en ? "PDF document" : "Documento PDF")}
                    {en ? " — Maximum 10 MiB" : " — Máximo de 10 MiB"}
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
                          en ? `Invalid file format: ${t(label)}.` : `Formato de arquivo inválido: ${label}.`
                        );

                        return;
                      }

                      if (
                        file.size > 10 * 1024 * 1024
                      ) {
                        e.target.value = "";

                        updateFile(key);

                        setError(
                          en ? `${t(label)}: the file must be at most 10 MiB.` : `${label}: o arquivo deve possuir até 10 MiB.`
                        );

                        return;
                      }

                      setError("");

                      updateFile(key, file);

                    }}
                  />

                  {files[key] && (
                    <small className="tc-hint">
                      {en ? "Selected file:" : "Arquivo selecionado:"}{" "}
                      {files[key]?.name}
                    </small>
                  )}

                </label>

              ))}

            </section>


            {/* COMPETITION FORMAT */}

            <section className="tc-panel">

              <h2>{en ? "Competition format" : "Formato da competição"}</h2>

              <p className="tc-hint">
                {en ? "Select the format used in each phase." : "Selecione o sistema de chaveamento utilizado em cada fase."}
              </p>

              <div className="tc-grid tc-competition-grid">

                {/* GROUP STAGE */}

                <fieldset className="tc-formats">

                  <legend>{en ? "Group stage" : "Fase de grupos"}</legend>

                  <label className="tc-option">

                    <input
                      type="radio"
                      name="pool"
                      value="none"
                      checked={pool === "none"}
                      onChange={() => setPool("none")}
                    />

                    <span>{en ? "No group stage" : "Sem fase de grupos"}</span>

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

                      <span>{t(label)}</span>

                    </label>

                  ))}

                </fieldset>


                {/* ELIMINATION STAGE */}

                <fieldset className="tc-formats">

                  <legend>{en ? "Elimination / final stage" : "Fase eliminatória / final"}</legend>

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

                      <span>{t(label)}</span>

                    </label>

                  ))}

                </fieldset>

              </div>


              {/* UNSUPPORTED FORMAT WARNING */}

             {unsupportedFormat && (
                <div className="tc-format-warning" role="alert">
                    <strong>
                    {en ? "Competition format not yet implemented" : "Formato de competição ainda não implementado"}
                    </strong>

                    <p>
                    {en ? "Only Swiss qualification and round-robin finals are currently available. Other formats will be added later." : "Atualmente, apenas está disponível o sistema suíço para a fase de grupos e todos contra todos nas eliminatórias/finais. Os demais formatos serão disponibilizados em futuras atualizações."}
                    </p>

                    <p>
                    {en ? "Select Swiss system for qualification and round robin for the final to continue." : "Selecione Sistema suíço na fase de grupos e Todos contra todos na fase eliminatória para continuar."}
                    </p>
                </div>
                )}

            </section>

            {children}

            {/* ERRORS */}

            {error && (

              <p
                className="tc-error"
                role="alert"
              >
                {error}
              </p>

            )}


            {/* BUTTONS */}

            <div className="tc-actions">

              <button
                type="button"
                onClick={onCancel}
              >
                {en ? "Cancel" : "Cancelar"}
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
                    ? unsupportedScoringMessage
                    : undefined
                }
              >
                {saving
                  ? (en ? "Saving..." : "Salvando...")
                  : (en ? "Create tournament" : "Criar torneio")}
              </button>

            </div>

          </fieldset>

        </form>

      </div>

    </main>
  );
}