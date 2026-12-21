export type BracketScoringMethod = "clean" | "subtraction" | "afterblow";
export type BracketControlPointsMode = "unchanged" | "add_one" | "specific";
export type BracketControlPoints = {
  mode: BracketControlPointsMode;
  value: number | null;
};
export type BracketScoring = {
  method: BracketScoringMethod;
  double_enabled: boolean;
  control_points?: BracketControlPoints;
};
export type BracketArena = {
  number: number;
  club: string;
  judge_name: string;
};

export type BracketModality =
  | "longsword"
  | "sabre"
  | "rapier"
  | "rapier_dagger"
  | "singlestick"
  | "sword_buckler"
  | "sidesword";

export type BracketFormat =
  | "round_robin"
  | "double_elimination"
  | "single_elimination"
  | "swiss";

export type BracketRegion = "limbs" | "torso" | "head";

export type BracketPoints = Record<BracketRegion, number>;

export type BracketSettings = {
  modalities: { modality: BracketModality; points: BracketPoints; match_time_limit_seconds?: number }[];
  qualification_format: BracketFormat | "none";
  finals_format: BracketFormat | "none";
  scoring?: BracketScoring;
  arenas?: BracketArena[];
};
