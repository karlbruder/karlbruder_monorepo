import { useTranslation } from "react-i18next";
import "@/features/tournament/components/staff-bracket-settings.css";
import { ArenaSettings } from "@/features/tournament/components/arena-settings";
import { ScoringSettings } from "@/features/tournament/components/scoring-settings";
import type { BracketFormat, BracketModality, BracketRegion, BracketSettings } from "@/features/tournament/types/bracket-settings";
import { bracketSettingsError, emptyBracketSettings } from "@/features/tournament/utils/staff-bracket-settings";
import { DEFAULT_SCORING } from "@/features/tournament/utils/staff-bracket-scoring";

const modalities: BracketModality[] = [
  "longsword",
  "sabre",
  "rapier",
  "rapier_dagger",
  "singlestick",
  "sword_buckler",
  "sidesword",
];
const formats: BracketFormat[] = [
  "round_robin",
  "double_elimination",
  "single_elimination",
  "swiss",
];
const regions: BracketRegion[] = ["limbs", "torso", "head"];
type Modality = BracketModality;
type Format = BracketFormat;
type Region = BracketRegion;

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

export function StaffBracketSettings({ value, onChange, disabled }: {
  value: BracketSettings | null; onChange: (value: BracketSettings) => void; disabled: boolean;
}) {
  const { t } = useTranslation("staffTournament");
  const settings = value ?? emptyBracketSettings();
  const hasSelectedDisciplines = settings.modalities.length > 0;
  function currentSettings() {
    return value ?? emptyBracketSettings();
  }
  function toggle(id: Modality, checked: boolean) {
    const current = currentSettings();
    onChange({ ...current, modalities: checked
      ? [...current.modalities, { modality: id, points: { limbs: 1, torso: 2, head: 3 }, match_time_limit_seconds: 180 }]
      : current.modalities.filter(item => item.modality !== id) });
  }
  function setPoints(id: Modality, region: Region, points: number) {
    const current = currentSettings();
    onChange({ ...current, modalities: current.modalities.map(item => item.modality === id
      ? { ...item, points: { ...item.points, [region]: points } } : item) });
  }
  const error = bracketSettingsError(value, t);
  return <div className="staff-bracket-settings">
    <section className="staff-bracket-panel">
      <h2>{t("disciplinesAndScoring")}</h2>
      <p>{t("selectDisciplinesAndPoints")}</p>
      {!hasSelectedDisciplines && <p>{t("noDisciplinesSelected")}</p>}
      <details className="staff-bracket-dropdown" open>
        <summary>{t("selectDisciplines")} ({settings.modalities.length})</summary>
        {modalities.map((id) => {
          const selected = settings.modalities.find(item => item.modality === id);
          return <div className="staff-bracket-modality" key={id}>
            <label className="staff-bracket-option">
              <input type="checkbox" checked={!!selected} disabled={disabled} onChange={event => toggle(id, event.target.checked)} />
              <span>{t(modalityLabelKeys[id])}</span>
            </label>
            {selected && <div className="staff-bracket-points">
              <label>
                {t("matchDurationSeconds")}
                <input type="number" min={1} step={1} value={selected.match_time_limit_seconds ?? 180} disabled={disabled}
                  onChange={event => onChange({ ...settings, modalities: settings.modalities.map(item => item.modality === id ? { ...item, match_time_limit_seconds: Number(event.target.value) } : item) })} />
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
    {hasSelectedDisciplines && <>
      <section className="staff-bracket-panel">
        <ScoringSettings
          value={settings.scoring ?? DEFAULT_SCORING}
          onChange={(scoring) =>
            onChange({
              ...settings,
              scoring,
            })
          }
          disabled={disabled}
        />
      </section>
      <section className="staff-bracket-panel">
        <ArenaSettings
          value={settings.arenas ?? []}
          onChange={(arenas) => onChange({ ...settings, arenas })}
          disabled={disabled}
        />
      </section>
      <section className="staff-bracket-panel">
        <h2>{t("competitionFormat")}</h2>
        <div className="staff-bracket-format-grid">
          <fieldset disabled={disabled}>
            <legend>{t("qualificationPhase")}</legend>
            <label className="staff-bracket-option"><input type="radio" name="staff-qualification-format" checked={settings.qualification_format === "none"} onChange={() => onChange({ ...settings, qualification_format: "none" })} /><span>{t("noQualification")}</span></label>
            {formats.map((id) => <label key={id} className="staff-bracket-option"><input type="radio" name="staff-qualification-format" checked={settings.qualification_format === id} onChange={() => onChange({ ...settings, qualification_format: id })} /><span>{t(formatLabelKeys[id])}</span></label>)}
          </fieldset>
          <fieldset disabled={disabled}>
            <legend>{t("finalPhase")}</legend>
            <label className="staff-bracket-option"><input type="radio" name="staff-final-format" checked={settings.finals_format === "none"} onChange={() => onChange({ ...settings, finals_format: "none" })} /><span>{t("noFinals")}</span></label>
            {formats.map((id) => <label key={id} className="staff-bracket-option"><input type="radio" name="staff-final-format" checked={settings.finals_format === id} onChange={() => onChange({ ...settings, finals_format: id })} /><span>{t(formatLabelKeys[id])}</span></label>)}
          </fieldset>
        </div>
        {error && <p className="staff-bracket-warning" role="alert">{error}</p>}
      </section>
    </>}
  </div>;
}
