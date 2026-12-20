import type { AppLanguage } from "@/utils/app-copy";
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
  ["longsword", "Espada longa", "Longsword"],
  ["sabre", "Sabre", "Sabre"],
  ["rapier", "Rapieira", "Rapier"],
  ["rapier_dagger", "Rapieira e adaga", "Rapier and dagger"],
  ["singlestick", "Singlestick", "Singlestick"],
  ["sword_buckler", "Espada e broquel", "Sword and buckler"],
  ["sidesword", "Espada de lado", "Sidesword"],
] as const;
const formats = [
  ["round_robin", "Todos contra todos", "Round robin"],
  ["double_elimination", "Eliminação dupla", "Double elimination"],
  ["single_elimination", "Mata-mata", "Single elimination"],
  ["swiss", "Sistema suíço", "Swiss system"],
] as const;
const regions = [["limbs", "Membros", "Limbs"], ["torso", "Tronco", "Torso"], ["head", "Cabeça", "Head"]] as const;
type Modality = typeof modalities[number][0];
type Format = typeof formats[number][0];
type Region = typeof regions[number][0];
type Points = Record<Region, number>;
export type BracketSettings = {
  modalities: { modality: Modality; points: Points; match_time_limit_seconds?: number }[];
  pool_format: Format | "none";
  elimination_format: Format;
  scoring?: ScoringConfig;
  arenas?: ArenaDefinition[];
};
export function emptyBracketSettings(): BracketSettings {
  return { modalities: [], pool_format: "swiss", elimination_format: "round_robin", scoring: { ...DEFAULT_SCORING }, arenas: [] };
}
export function bracketSettingsError(settings: BracketSettings | null, en: boolean): string {
  if (!settings) return "";
  if (settings.pool_format !== "swiss" || settings.elimination_format !== "round_robin") {
    return en ? "Competition format not implemented. Select Swiss for pools and Round robin for finals." : "Formato de competição ainda não implementado. Selecione Sistema suíço na fase classificatória e Todos contra todos na fase final.";
  }
  if (!settings.modalities.length) return en ? "Select at least one discipline." : "Selecione pelo menos uma modalidade.";
  if (settings.modalities.some(item => !Number.isSafeInteger(item.match_time_limit_seconds ?? 180) || (item.match_time_limit_seconds ?? 180) < 1)) {
    return en ? "Enter a positive whole number of seconds for each discipline." : "Informe uma duração em segundos inteira e positiva para cada modalidade.";
  }
  if (settings.modalities.some(({points}) => Object.values(points).every(value => value === 0))) {
    return en ? "Each discipline must award points in at least one region." : "Cada modalidade deve ter ao menos uma região com pontuação positiva.";
  }
  return "";
}
export function StaffBracketSettings({ value, onChange, language, disabled }: {
  value: BracketSettings | null; onChange: (value: BracketSettings) => void; language: AppLanguage; disabled: boolean;
}) {
  const en = language === "en";
  if (!value) return <section className="staff-bracket-panel">
    <h2>{en ? "Competition settings" : "Configurações da competição"}</h2>
    <p>{en ? "This tournament has no bracket configuration yet." : "Este torneio ainda não possui configurações de chaveamento."}</p>
    <button type="button" disabled={disabled} onClick={() => onChange(emptyBracketSettings())}>{en ? "Configure brackets" : "Configurar chaveamento"}</button>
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
  const error = bracketSettingsError(value, en);
  return <div className="staff-bracket-settings">
    <section className="staff-bracket-panel">
      <h2>{en ? "Disciplines and scoring" : "Modalidades e pontuação"}</h2>
      <p>{en ? "Select disciplines and points by body region." : "Selecione as modalidades e os pontos por região do corpo."}</p>
      <details className="staff-bracket-dropdown" open>
        <summary>{en ? "Select disciplines" : "Selecionar modalidades"} ({value.modalities.length})</summary>
        {modalities.map(([id, pt, english]) => {
          const selected = value.modalities.find(item => item.modality === id);
          return <div className="staff-bracket-modality" key={id}>
            <label className="staff-bracket-option">
              <input type="checkbox" checked={!!selected} disabled={disabled} onChange={event => toggle(id, event.target.checked)} />
              <span>{en ? english : pt}</span>
            </label>
            {selected && <div className="staff-bracket-points">
              <label>
                {en ? "Match duration (seconds)" : "Duração da luta (segundos)"}
                <input type="number" min={1} step={1} value={selected.match_time_limit_seconds ?? 180} disabled={disabled}
                  onChange={event => onChange({ ...value, modalities: value.modalities.map(item => item.modality === id ? { ...item, match_time_limit_seconds: Number(event.target.value) } : item) })} />
              </label>
              {regions.map(([region, label, translated]) => <label key={region}>
                {en ? translated : label}
                <select value={selected.points[region]} disabled={disabled} onChange={event => setPoints(id, region, Number(event.target.value))}>
                  {[0, 1, 2, 3].map(point => <option key={point} value={point}>{point}</option>)}
                </select>
              </label>)}
            </div>}
          </div>;
        })}
      </details>
      <p>{en ? "0 means no points for that region." : "0 indica que a região não concede pontos."}</p>
    </section>
    {/* SCORING CALCULATION */}

    <section className="staff-bracket-panel">
      <ScoringSettings
        en={en}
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
        en={en}
      />
    </section>
    <section className="staff-bracket-panel">
      <h2>{en ? "Competition format" : "Formato da competição"}</h2>
      <div className="staff-bracket-format-grid">
        <fieldset disabled={disabled}>
          <legend>{en ? "Pool phase" : "Fase de grupos"}</legend>
          <label className="staff-bracket-option"><input type="radio" name="staff-pool-format" checked={value.pool_format === "none"} onChange={() => onChange({ ...value, pool_format: "none" })} /><span>{en ? "No pools" : "Sem fase de grupos"}</span></label>
          {formats.map(([id, pt, english]) => <label key={id} className="staff-bracket-option"><input type="radio" name="staff-pool-format" checked={value.pool_format === id} onChange={() => onChange({ ...value, pool_format: id })} /><span>{en ? english : pt}</span></label>)}
        </fieldset>
        <fieldset disabled={disabled}>
          <legend>{en ? "Final phase" : "Fase eliminatória / final"}</legend>
          {formats.map(([id, pt, english]) => <label key={id} className="staff-bracket-option"><input type="radio" name="staff-final-format" checked={value.elimination_format === id} onChange={() => onChange({ ...value, elimination_format: id })} /><span>{en ? english : pt}</span></label>)}
        </fieldset>
      </div>
      {error && <p className="staff-bracket-warning" role="alert">{error}</p>}
    </section>
  </div>;
}
