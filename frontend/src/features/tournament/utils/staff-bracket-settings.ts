import type { TFunction } from "i18next";
import { DEFAULT_SCORING } from "@/features/tournament/utils/staff-bracket-scoring";
import type { BracketSettings } from "@/features/tournament/types/bracket-settings";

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
  if (settings.modalities.some(({ points }) => Object.values(points).every(value => value === 0))) {
    return t("disciplineMustAwardPoints");
  }
  return "";
}

// The single-discipline form displays capacity alongside the event details.
export function preserveDisciplineSettings(previous: BracketSettings | null, next: BracketSettings, capacity: string) {
  const before = previous?.modalities ?? [];
  if (before.length === 1 && next.modalities.length > 1) {
    const modalities = next.modalities.map(item => item.modality === before[0].modality
      ? { ...item, competitor_capacity: capacity.trim() ? Number(capacity) : null }
      : item);
    return { settings: { ...next, modalities }, capacity: "" };
  }
  if (before.length > 1 && next.modalities.length === 1) {
    const [remaining] = next.modalities;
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

export function withDisciplineCapacity(modalities: BracketSettings["modalities"], capacity: number | null) {
  return modalities.length === 1 ? [{ ...modalities[0], competitor_capacity: capacity }] : modalities;
}
