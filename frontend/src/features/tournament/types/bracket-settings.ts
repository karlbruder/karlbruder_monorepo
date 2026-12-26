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
  name?: string;
  judge_name: string;
};

export type DisciplineSlug =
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
  avoid_club_opponents?: boolean;
  avoid_club_judges?: boolean;
  disciplines: { competitor_capacity?: number | null; max_exchanges_per_match?: number; control_points?: number;
    max_exchanges_per_match_by_phase?: Partial<Record<"qualification" | "finals" | "qualification_ties" | "final_ties", number>>;
    discipline: DisciplineSlug; points: BracketPoints; match_time_limit_seconds?: number }[];
  qualification_format: BracketFormat | "none";
  finals_format: BracketFormat | "none";
  scoring?: BracketScoring;
  arenas?: BracketArena[];
};

export const disciplineLabelKeys = {
  longsword: "longsword",
  sabre: "sabre",
  rapier: "rapier",
  rapier_dagger: "rapierAndDagger",
  singlestick: "singlestick",
  sword_buckler: "swordAndBuckler",
  sidesword: "sidesword",
} as const;

export type DisciplineCapacity = {
  id: number;
  discipline: DisciplineSlug;
  capacity: number | null;
  occupied: number;
};
