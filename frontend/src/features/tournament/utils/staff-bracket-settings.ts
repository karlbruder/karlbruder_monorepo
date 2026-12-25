import type { TFunction } from "i18next";
import { DEFAULT_SCORING } from "@/features/tournament/utils/staff-bracket-scoring";
import type { BracketSettings } from "@/features/tournament/types/bracket-settings";

export function emptyBracketSettings(): BracketSettings {
  return { disciplines: [], qualification_format: "swiss", finals_format: "round_robin", scoring: { ...DEFAULT_SCORING }, arenas: [] };
}

export function bracketSettingsError(settings: BracketSettings | null, t: TFunction<"staffTournament">): string {
  if (!settings) return "";
  const qualificationSupported = settings.qualification_format === "swiss" || settings.qualification_format === "none";
  const finalsSupported = settings.finals_format === "round_robin" || settings.finals_format === "none";
  if (!qualificationSupported || !finalsSupported || (settings.qualification_format === "none" && settings.finals_format === "none")) {
    return t("competitionFormatNotImplemented");
  }
  if (!settings.disciplines.length) return t("selectAtLeastOneDiscipline");
  if (settings.disciplines.some(item => !Number.isSafeInteger(item.match_time_limit_seconds ?? 180) || (item.match_time_limit_seconds ?? 180) < 1)) {
    return t("enterPositiveMatchDuration");
  }
  if (settings.disciplines.some(({ points }) => Object.values(points).every(value => value === 0))) {
    return t("disciplineMustAwardPoints");
  }
  return "";
}

// The single-discipline form displays capacity alongside the event details.
export function preserveDisciplineSettings(previous: BracketSettings | null, next: BracketSettings, capacity: string) {
  const before = previous?.disciplines ?? [];
  if (before.length === 1 && next.disciplines.length > 1) {
    const disciplines = next.disciplines.map(item => item.discipline === before[0].discipline
      ? { ...item, competitor_capacity: capacity.trim() ? Number(capacity) : null }
      : item);
    return { settings: { ...next, disciplines }, capacity: "" };
  }
  if (before.length > 1 && next.disciplines.length === 1) {
    const [remaining] = next.disciplines;
    const scoring = next.scoring ?? DEFAULT_SCORING;
    const control = remaining.control_points ?? scoring.control_points?.value ?? 3;
    return {
      settings: {
        ...next,
        scoring: { ...scoring, control_points: { mode: "specific" as const, value: control } },
      },
      capacity: String(remaining.competitor_capacity ?? ""),
    };
  }
  return { settings: next, capacity };
}

export function withDisciplineCapacity(disciplines: BracketSettings["disciplines"], capacity: number | null) {
  return disciplines.length === 1 ? [{ ...disciplines[0], competitor_capacity: capacity }] : disciplines;
}
