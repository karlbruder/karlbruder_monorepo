import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import "@/features/tournament/components/staff-bracket-settings.css";
import {
  ArenaSettings,
  type ArenaDefinition,
} from "@/features/brackets/components/arena-settings";
import {
  ScoringSettings,
  DEFAULT_SCORING,
  type ScoringConfig,
} from "@/features/brackets/components/scoring-settings";

const modalities = [
  "longsword",
  "sabre",
  "rapier",
  "rapier_dagger",
  "singlestick",
  "sword_buckler",
  "sidesword",
] as const;
const formats = [
  "round_robin",
  "double_elimination",
  "single_elimination",
  "swiss",
] as const;
const regions = ["limbs", "torso", "head"] as const;
type Modality = typeof modalities[number];
type Format = typeof formats[number];
type Region = typeof regions[number];
type Points = Record<Region, number>;
export type BracketSettings = {
  modalities: { modality: Modality; points: Points; match_time_limit_seconds?: number }[];
  qualification_format: Format | "none";
  finals_format: Format | "none";
  scoring?: ScoringConfig;
  arenas?: ArenaDefinition[];
};

const modalityLabelKeys = {
  longsword: "longsword",
  sabre: "sabre",
  rapier: "rapier",
  rapier_dagger: "rapierAndDagger",
  singlestick: "singlestick",
  sword_buckler: "swordAndBuckler",
  sidesword: "sidesword",
} as const;

const formatLabelKeys = {
  round_robin: "roundRobin",
  double_elimination: "doubleElimination",
  single_elimination: "singleElimination",
  swiss: "swiss",
} as const;

export function emptyBracketSettings(): BracketSettings {
  return { modalities: [], qualification_format: "swiss", finals_format: "round_robin", scoring: { ...DEFAULT_SCORING }, arenas: [] };
}
export function bracketSettingsError(settings: BracketSettings | null, t: TFunction<"staffTournament">): string {
  if (!settings) return "";
  const qualificationSupported = settings.qualification_format === "swiss" || settings.qualification_format === "none";
  const finalsSupported = settings.finals_format === "round_robin" || settings.finals_format === "none";
  if (!qualificationSupported || !finalsSupported || (settings.qualification_format === "none" && settings.finals_format === "none")) {
    return t("competitionFormatNotImplemented");
  }
  if (!settings.modalities.length) return t("selectAtLeastOneDiscipline");
  if (settings.modalities.some(item => !Number.isSafeInteger(item.match_time_limit_seconds ?? 180) || (item.match_time_limit_seconds ?? 180) < 1)) {
    return t("enterPositiveMatchDuration");
  }
  if (settings.modalities.some(({points}) => Object.values(points).every(value => value === 0))) {
    return t("disciplineMustAwardPoints");
  }
  return "";
}
export function StaffBracketSettings({ value, onChange, disabled }: {
  value: BracketSettings | null; onChange: (value: BracketSettings) => void; disabled: boolean;
}) {
  const { t } = useTranslation("staffTournament");
  if (!value) return <section className="staff-bracket-panel">
    <h2>{t("competitionSettings")}</h2>
    <p>{t("noBracketConfiguration")}</p>
    <button type="button" disabled={disabled} onClick={() => onChange(emptyBracketSettings())}>{t("configureBrackets")}</button>
  </section>;
  function toggle(id: Modality, checked: boolean) {
    if (!value) return;
    onChange({ ...value, modalities: checked
      ? [...value.modalities, { modality: id, points: { limbs: 1, torso: 2, head: 3 }, match_time_limit_seconds: 180 }]
      : value.modalities.filter(item => item.modality !== id) });
  }
  function setPoints(id: Modality, region: Region, points: number) {
    if (!value) return;
    onChange({ ...value, modalities: value.modalities.map(item => item.modality === id
      ? { ...item, points: { ...item.points, [region]: points } } : item) });
  }
  const error = bracketSettingsError(value, t);
  return <div className="staff-bracket-settings">
    <section className="staff-bracket-panel">
      <h2>{t("disciplinesAndScoring")}</h2>
      <p>{t("selectDisciplinesAndPoints")}</p>
      <details className="staff-bracket-dropdown" open>
        <summary>{t("selectDisciplines")} ({value.modalities.length})</summary>
        {modalities.map((id) => {
          const selected = value.modalities.find(item => item.modality === id);
          return <div className="staff-bracket-modality" key={id}>
            <label className="staff-bracket-option">
              <input type="checkbox" checked={!!selected} disabled={disabled} onChange={event => toggle(id, event.target.checked)} />
              <span>{t(modalityLabelKeys[id])}</span>
            </label>
            {selected && <div className="staff-bracket-points">
              <label>
                {t("matchDurationSeconds")}
                <input type="number" min={1} step={1} value={selected.match_time_limit_seconds ?? 180} disabled={disabled}
                  onChange={event => onChange({ ...value, modalities: value.modalities.map(item => item.modality === id ? { ...item, match_time_limit_seconds: Number(event.target.value) } : item) })} />
              </label>
              {regions.map((region) => <label key={region}>
                {t(region)}
                <select value={selected.points[region]} disabled={disabled} onChange={event => setPoints(id, region, Number(event.target.value))}>
                  {[0, 1, 2, 3].map(point => <option key={point} value={point}>{point}</option>)}
                </select>
              </label>)}
            </div>}
          </div>;
        })}
      </details>
      <p>{t("zeroMeansNoPoints")}</p>
    </section>
    {/* SCORING CALCULATION */}

    <section className="staff-bracket-panel">
      <ScoringSettings
        value={value.scoring ?? DEFAULT_SCORING}
        onChange={(scoring) =>
          onChange({
            ...value,
            scoring,
          })
        }
        disabled={disabled}
      />
    </section>
    <section className="staff-bracket-panel">
      <ArenaSettings
        value={value.arenas ?? []}
        onChange={(arenas) => onChange({ ...value, arenas })}
        disabled={disabled}
      />
    </section>
    <section className="staff-bracket-panel">
      <h2>{t("competitionFormat")}</h2>
      <div className="staff-bracket-format-grid">
        <fieldset disabled={disabled}>
          <legend>{t("qualificationPhase")}</legend>
          <label className="staff-bracket-option"><input type="radio" name="staff-qualification-format" checked={value.qualification_format === "none"} onChange={() => onChange({ ...value, qualification_format: "none" })} /><span>{t("noQualification")}</span></label>
          {formats.map((id) => <label key={id} className="staff-bracket-option"><input type="radio" name="staff-qualification-format" checked={value.qualification_format === id} onChange={() => onChange({ ...value, qualification_format: id })} /><span>{t(formatLabelKeys[id])}</span></label>)}
        </fieldset>
        <fieldset disabled={disabled}>
          <legend>{t("finalPhase")}</legend>
          <label className="staff-bracket-option"><input type="radio" name="staff-final-format" checked={value.finals_format === "none"} onChange={() => onChange({ ...value, finals_format: "none" })} /><span>{t("noFinals")}</span></label>
          {formats.map((id) => <label key={id} className="staff-bracket-option"><input type="radio" name="staff-final-format" checked={value.finals_format === id} onChange={() => onChange({ ...value, finals_format: id })} /><span>{t(formatLabelKeys[id])}</span></label>)}
        </fieldset>
      </div>
      {error && <p className="staff-bracket-warning" role="alert">{error}</p>}
    </section>
  </div>;
}
