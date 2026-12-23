import type { BracketControlPoints, BracketScoring } from "@/features/tournament/types/bracket-settings";

export const DEFAULT_CONTROL_POINTS: BracketControlPoints = {
  mode: "specific",
  value: 3,
};

export const DEFAULT_SCORING: BracketScoring = {
  method: "clean",
  double_enabled: false,
  control_points: DEFAULT_CONTROL_POINTS,
};

export function isControlPointsSupported(control: BracketControlPoints): boolean {
  return control.mode === "specific" && control.value !== null && Number.isSafeInteger(control.value) && control.value >= 0;
}

export function isScoringSupported(scoring: BracketScoring): boolean {
  return scoring.method === "clean"
    && !scoring.double_enabled
    && isControlPointsSupported(scoring.control_points ?? DEFAULT_CONTROL_POINTS);
}

export function staffScoringIsSupported(settings: { scoring?: BracketScoring | null } | null) {
  return isScoringSupported(settings?.scoring ?? DEFAULT_SCORING);
}
