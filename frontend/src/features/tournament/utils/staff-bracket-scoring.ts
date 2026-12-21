type StaffScoring = {
  method?: string;
  double_enabled?: boolean;
  control_points?: {
    mode?: string;
    value?: number | null;
  };
};

const defaultScoring: StaffScoring = {
  method: "clean",
  double_enabled: false,
  control_points: { mode: "specific", value: 3 },
};

export function staffScoringIsSupported(settings: { scoring?: StaffScoring | null } | null) {
  const scoring = settings?.scoring ?? defaultScoring;
  const controlPoints = scoring.control_points ?? defaultScoring.control_points!;
  return scoring.method === "clean"
    && !scoring.double_enabled
    && controlPoints.mode === "specific"
    && controlPoints.value === 3;
}
