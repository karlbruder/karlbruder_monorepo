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
