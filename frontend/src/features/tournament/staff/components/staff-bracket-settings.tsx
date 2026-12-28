import { useTranslation } from "react-i18next";
import "@/features/tournament/staff/components/staff-bracket-settings.css";
import { ArenaSettings } from "@/features/tournament/staff/components/arena-settings";
import { ScoringSettings } from "@/features/tournament/staff/components/scoring-settings";
import { disciplineLabelKeys } from "@/features/tournament/staff/utils/discipline-labels";
import { bracketSettingsError, emptyBracketSettings } from "@/features/tournament/staff/utils/staff-bracket-settings";
import { DEFAULT_SCORING } from "@/features/tournament/staff/utils/staff-bracket-scoring";
import type { BracketFormat, DisciplineSlug, BracketRegion, BracketSettings } from "@/features/tournament/api/schemas";

const disciplines: DisciplineSlug[] = [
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
type Discipline = DisciplineSlug;
type Region = BracketRegion;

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
  const hasSelectedDisciplines = settings.disciplines.length > 0;
  function currentSettings() {
    return value ?? emptyBracketSettings();
  }
  function toggle(id: Discipline, checked: boolean) {
    const current = currentSettings();
    onChange({ ...current, disciplines: checked
      ? [...current.disciplines, { discipline: id, points: { limbs: 1, torso: 2, head: 3 }, match_time_limit_seconds: 180 }]
      : current.disciplines.filter(item => item.discipline !== id) });
  }
  function updateDiscipline(id: Discipline, changes: Partial<BracketSettings["disciplines"][number]>) {
    onChange({ ...settings, disciplines: settings.disciplines.map(item =>
      item.discipline === id ? { ...item, ...changes } : item) });
  }
  function setPoints(id: Discipline, region: Region, points: number) {
    const current = currentSettings();
    onChange({ ...current, disciplines: current.disciplines.map(item => item.discipline === id
      ? { ...item, points: { ...item.points, [region]: points } } : item) });
  }
  const error = bracketSettingsError(value, t);
  return <div className="staff-bracket-settings">
    <section className="staff-bracket-panel">
      <h2>{t("disciplinesAndScoring")}</h2>
      <p>{t("selectDisciplinesAndPoints")}</p>
      {!hasSelectedDisciplines && <p>{t("noDisciplinesSelected")}</p>}
      <details className="staff-bracket-dropdown" open>
        <summary>{t("selectDisciplines")} ({settings.disciplines.length})</summary>
        {disciplines.map((id) => {
          const selected = settings.disciplines.find(item => item.discipline === id);
          return <div className="staff-bracket-discipline" key={id}>
            <label className="staff-bracket-option">
              <input type="checkbox" checked={!!selected} disabled={disabled} onChange={event => toggle(id, event.target.checked)} />
              <span>{t(disciplineLabelKeys[id])}</span>
            </label>
            {selected && <div className="staff-bracket-points">
              <label>
                {t("matchDurationSeconds")}
                <input type="number" min={1} step={1} value={selected.match_time_limit_seconds ?? 180} disabled={disabled}
                  onChange={event => onChange({ ...settings, disciplines: settings.disciplines.map(item => item.discipline === id ? { ...item, match_time_limit_seconds: Number(event.target.value) } : item) })} />
              </label>
              {settings.disciplines.length > 1 && <label>{t("competitorCapacityField")}
                <input type="number" min={0} disabled={disabled} value={selected.competitor_capacity ?? ""}
                  onChange={event => updateDiscipline(id, { competitor_capacity: event.target.value === "" ? null : event.target.valueAsNumber })} />
              </label>}
              <label>{t("maxExchangesPerMatch")}
                <input type="number" min={1} required disabled={disabled} value={selected.max_exchanges_per_match ?? 7}
                  onChange={event => updateDiscipline(id, { max_exchanges_per_match: Number(event.target.value) })} />
              </label>
              {settings.disciplines.length > 1 && <label>{t("controlValue")}
                <input type="number" min={0} required disabled={disabled} value={selected.control_points ?? settings.scoring?.control_points?.value ?? 3}
                  onChange={event => updateDiscipline(id, { control_points: Number(event.target.value) })} />
              </label>}
              {(["qualification", "qualification_ties", "finals", "final_ties"] as const).map(phase => (
                <label key={phase}>{t(phase === "qualification_ties" ? "qualificationTies" : phase === "final_ties" ? "finalTies" : phase)}
                  <input type="number" min={1} disabled={disabled} placeholder={String(selected.max_exchanges_per_match ?? 7)}
                    value={selected.max_exchanges_per_match_by_phase?.[phase] ?? ""}
                    onChange={event => {
                      const overrides = { ...selected.max_exchanges_per_match_by_phase };
                      if (event.target.value) overrides[phase] = event.target.valueAsNumber;
                      else delete overrides[phase];
                      updateDiscipline(id, { max_exchanges_per_match_by_phase: overrides });
                    }} />
                </label>
              ))}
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
        {(["avoid_club_opponents", "avoid_club_judges"] as const).map(key => (
          <label className="staff-bracket-option" key={key}>
            <input type="checkbox" checked={settings[key] ?? false} disabled={disabled}
              onChange={event => onChange({ ...settings, [key]: event.target.checked })} />
            {t(key === "avoid_club_opponents" ? "avoidClubOpponents" : "avoidClubJudges")}
          </label>
        ))}
        <ScoringSettings
          showControl={settings.disciplines.length === 1}
          value={settings.scoring ?? DEFAULT_SCORING}
          onChange={(scoring) =>
            onChange({
              ...settings,
              scoring,
              disciplines: settings.disciplines.length > 1 ? settings.disciplines : settings.disciplines.map(item => ({
                ...item, control_points: scoring.control_points?.value ?? undefined,
              })),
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
        <h2>{t("bracketFormat")}</h2>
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
