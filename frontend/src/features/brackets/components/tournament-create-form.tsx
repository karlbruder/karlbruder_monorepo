import { useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import "@/features/brackets/styles/tournament-create.css";
import {
  ArenaSettings,
  type ArenaDefinition,
} from "@/features/brackets/components/arena-settings";
import {
  ScoringSettings,
  DEFAULT_SCORING,
  isScoringSupported,
  type ScoringConfig,
} from "@/features/brackets/components/scoring-settings";

const modalities = [
  ["longsword", "longsword"],
  ["sabre", "sabre"],
  ["rapier", "rapier"],
  ["rapier_dagger", "rapierAndDagger"],
  ["singlestick", "singlestick"],
  ["sword_buckler", "swordAndBuckler"],
  ["sidesword", "sidesword"],
] as const;

const formats = [
  ["round_robin", "roundRobin"],
  ["double_elimination", "doubleElimination"],
  ["single_elimination", "singleElimination"],
  ["swiss", "swiss"],
] as const;

type Modality = typeof modalities[number][0];

type Format = typeof formats[number][0];

type Region = "limbs" | "torso" | "head";

type Points = Record<Region, number>;

type DocumentKey =
  | "cover"
  | "ruleset";

const regions: Region[] = ["limbs", "torso", "head"];

const documents: [DocumentKey, "tournamentCover" | "technicalRules", string][] = [
  ["cover", "tournamentCover", "image/png"],
  ["ruleset", "technicalRules", "application/pdf"],
];

const createErrorKeys: Record<string, "accessDeniedStaff" | "invalidFileSize" | "invalidFileName" | "invalidProducts" | "productUnavailable" | "chooseSwissQualification" | "onlyCleanScoring" | "selectControlPointsOfThree"> = {
  access_denied: "accessDeniedStaff",
  invalid_file_size: "invalidFileSize",
  invalid_file_name: "invalidFileName",
  invalid_products: "invalidProducts",
  product_unavailable: "productUnavailable",
  unsupported_competition_format: "chooseSwissQualification",
  unsupported_scoring_method: "onlyCleanScoring",
  unsupported_control_points: "selectControlPointsOfThree",
};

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

  qualification_format: Format | "none";
  finals_format: Format | "none";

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

export function TournamentCreateForm({
  onSubmit,
  onCancel,
  children,
}: Props) {
  const { t } = useTranslation("competition");
  const { t: tCommon } = useTranslation("common");
  const unsupportedScoringMessage = t("onlyCleanHitAndControlThree");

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
  const [elim, setElim] = useState<Format | "none">("round_robin");

  const unsupportedFormat =
    (pool !== "swiss" && pool !== "none") ||
    (elim !== "round_robin" && elim !== "none") ||
    (pool === "none" && elim === "none");

  const [error, setError] = useState("");

  const [saving, setSaving] = useState(false);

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
      setError(t("selectSwissAndRoundRobin"));
      return;
    }

    const participantCapacity = Number(capacity);

    if (!name.trim()) {
      setError(t("enterTournamentName"));
      return;
    }

    if (!description.trim()) {
      setError(t("enterTournamentDescription"));
      return;
    }

    if (!start || !end) {
      setError(t("enterTournamentDates"));
      return;
    }

    if (end < start) {
      setError(t("endDateBeforeStart"));
      return;
    }

    if (
      registrationOpens
      && registrationCloses
      && registrationCloses < registrationOpens
    ) {
      setError(t("registrationCloseBeforeOpen"));
      return;
    }

    if (
      !Number.isSafeInteger(participantCapacity) ||
      participantCapacity < 1
    ) {
      setError(t("enterValidCapacity"));
      return;
    }

    const chosen = modalities.flatMap(([id]) => {
      const points = selected[id];

      return points
        ? [{ modality: id, points, match_time_limit_seconds: Number(timeLimits[id] ?? "180") }]
        : [];
    });

    if (!chosen.length) {
      setError(t("selectAtLeastOneDiscipline"));
      return;
    }

    if (
      chosen.some(({ points }) =>
        Object.values(points).every((p) => p === 0)
      )
    ) {
      setError(t("disciplineMustAwardPoints"));
      return;
    }

    if (chosen.some(({ match_time_limit_seconds }) => !Number.isSafeInteger(match_time_limit_seconds) || match_time_limit_seconds < 1)) {
      setError(t("enterValidMatchDuration"));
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

        qualification_format: pool,
        finals_format: elim,

        documents: files,

        registration_opens_on: registrationOpens,
        registration_closes_on: registrationCloses,
        is_internal: internal,
        is_registration_closed: registrationClosed,
      });

    } catch (caught) {
      const code = caught instanceof Error ? caught.message : "";
      setError(createErrorKeys[code] ? t(createErrorKeys[code]) : t("couldNotCreateTournament"));

    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="tournament-create">

      <div className="tc-container">

        <header>
          <span className="tc-kicker">
            {t("administrationTournaments")}
          </span>

          <h1>{t("createTournament")}</h1>

          <p>
            {t("configureDisciplinesDocumentsFormat")}
          </p>
        </header>

        <form onSubmit={submit}>

          <fieldset
            disabled={saving}
            className="tc-body"
          >

            <section className="tc-panel">

              <h2>{t("generalInformation")}</h2>

              <label>
                {t("tournamentName")}

                <input
                  required
                  type="text"
                  maxLength={200}
                  placeholder={t("tournamentNameExample")}
                  value={name}
                  onChange={(e) =>
                    setName(e.target.value)
                  }
                />
              </label>

              <label>
                {tCommon("description")}

                <textarea
                  required
                  rows={5}
                  placeholder={t("describeTournament")}
                  value={description}
                  onChange={(e) =>
                    setDescription(e.target.value)
                  }
                />
              </label>

              <div className="tc-grid">

                <label>
                  {t("startDate")}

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
                  {t("endDate")}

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
                {t("maximumCapacity")}

                <input
                  required
                  type="number"
                  min={1}
                  step={1}
                  placeholder={t("capacityExample")}
                  value={capacity}
                  onChange={(e) =>
                    setCapacity(e.target.value)
                  }
                />
              </label>

              <div className="tc-grid">
                <label>
                  {t("registrationOpens")}
                  <input
                    type="date"
                    value={registrationOpens}
                    onChange={(e) => setRegistrationOpens(e.target.value)}
                  />
                </label>

                <label>
                  {t("registrationCloses")}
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
                <span>{t("internalTournament")}</span>
              </label>

              <label className="tc-option">
                <input
                  type="checkbox"
                  checked={registrationClosed}
                  onChange={(e) => setRegistrationClosed(e.target.checked)}
                />
                <span>{t("registrationClosed")}</span>
              </label>

            </section>

            <section className="tc-panel">

              <h2>{t("disciplinesAndScoring")}</h2>

              <p className="tc-hint">
                {t("selectTournamentDisciplines")}
              </p>

              <details className="tc-dropdown">

                <summary>
                  {t("selectDisciplines")}
                  ({Object.keys(selected).length})
                </summary>

                {modalities.map(([id, labelKey]) => (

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

                      {t(labelKey)}

                    </label>

                    {selected[id] && (

                      <div className="tc-grid tc-points">
                        <label>
                          {t("matchDurationSeconds")}
                          <input type="number" min={1} step={1} required value={timeLimits[id] ?? "180"}
                            onChange={(event) => setTimeLimits(old => ({ ...old, [id]: event.target.value }))} />
                        </label>

                        {regions.map((region) => (

                          <label key={region}>

                            {t(region)}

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
                {t("zeroMeansNoPoints")}
              </p>

            </section>

            <section className="tc-panel">
            <ScoringSettings
                value={scoring}
                onChange={setScoring}
                disabled={saving}
            />
            </section>

            <section className="tc-panel">
              <ArenaSettings
                value={arenas}
                onChange={setArenas}
                disabled={saving}
              />
            </section>

            <section className="tc-panel">

              <h2>{t("coverAndRules")}</h2>

              {documents.map(([key, labelKey, mime]) => (

                <label
                  className="tc-file"
                  key={key}
                >

                  {t(labelKey)}

                  <small>
                    {mime === "image/png"
                      ? t("pngImage")
                      : t("pdfDocument")}
                    {t("maximum10Mib")}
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

                        setError(t("invalidFileFormat", { label: t(labelKey) }));

                        return;
                      }

                      if (
                        file.size > 10 * 1024 * 1024
                      ) {
                        e.target.value = "";

                        updateFile(key);

                        setError(t("fileTooLarge", { label: t(labelKey) }));

                        return;
                      }

                      setError("");

                      updateFile(key, file);

                    }}
                  />

                  {files[key] && (
                    <small className="tc-hint">
                      {t("selectedFile")}{" "}
                      {files[key]?.name}
                    </small>
                  )}

                </label>

              ))}

            </section>

            <section className="tc-panel">

              <h2>{t("competitionFormat")}</h2>

              <p className="tc-hint">
                {t("selectPhaseFormat")}
              </p>

              <div className="tc-grid tc-competition-grid">

                <fieldset className="tc-formats">

                  <legend>{t("qualificationPhase")}</legend>

                  <label className="tc-option">

                    <input
                      type="radio"
                      name="pool"
                      value="none"
                      checked={pool === "none"}
                      onChange={() => setPool("none")}
                    />

                    <span>{t("noQualification")}</span>

                  </label>

                  {formats.map(([id, labelKey]) => (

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

                      <span>{t(labelKey)}</span>

                    </label>

                  ))}

                </fieldset>

                <fieldset className="tc-formats">

                  <legend>{t("eliminationFinalStage")}</legend>

                  <label className="tc-option">
                    <input
                      type="radio"
                      name="elim"
                      value="none"
                      checked={elim === "none"}
                      onChange={() => setElim("none")}
                    />
                    <span>{t("noFinals")}</span>
                  </label>

                  {formats.map(([id, labelKey]) => (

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

                      <span>{t(labelKey)}</span>

                    </label>

                  ))}

                </fieldset>

              </div>

             {unsupportedFormat && (
                <div className="tc-format-warning" role="alert">
                    <strong>
                    {t("competitionFormatNotImplemented")}
                    </strong>

                    <p>
                    {t("onlySwissAndRoundRobinAvailable")}
                    </p>

                    <p>
                    {t("selectSwissAndRoundRobinToContinue")}
                    </p>
                </div>
                )}

            </section>

            {children}

            {error && (

              <p
                className="tc-error"
                role="alert"
              >
                {error}
              </p>

            )}

            <div className="tc-actions">

              <button
                type="button"
                onClick={onCancel}
              >
                {tCommon("cancel")}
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
                  ? t("saving")
                  : t("createTournament")}
              </button>

            </div>

          </fieldset>

        </form>

      </div>

    </main>
  );
}
