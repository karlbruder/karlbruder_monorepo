import { localeFor } from "@/lib/i18n";
import type { MatchExchange, Phase } from "@/features/brackets/api/competition";

export type Tab = "qualification" | "finals" | "results" | "manage";
export type Selection = { phase: Phase; round: number; match: number };
export type Act = (body: Record<string, unknown>) => Promise<unknown>;

export const disciplineLabels: Record<string, string> = {
  longsword: "longsword",
  sabre: "sabre",
  rapier: "rapier",
  rapier_dagger: "rapierAndDagger",
  singlestick: "singlestick",
  sword_buckler: "swordAndBuckler",
  sidesword: "sidesword",
};

export const exchangeKinds: Record<MatchExchange["kind"], string> = {
  limbs: "limbs",
  torso: "torso",
  head: "head",
  control: "controlHit",
  none: "noScore",
  inconclusive: "unresolvedExchange",
  double: "doubleExchange",
  afterblow: "afterblowExchange",
  ringout: "ringoutExchange",
};

export const scorelessExchangeKinds = ["double", "afterblow", "inconclusive", "ringout"] as const;

export function isScorelessExchangeKind(kind: MatchExchange["kind"]): kind is "none" | typeof scorelessExchangeKinds[number] {
  return kind === "none" || kind === "double" || kind === "afterblow" || kind === "inconclusive" || kind === "ringout";
}

export const competitionAreas: { id: Tab; title: string; description: string; symbol: string }[] = [
  { id: "qualification", title: "qualificationPhase", description: "standingsRoundsAndMatches", symbol: "☷" },
  { id: "finals", title: "finalPhase", description: "matchesBetweenQualifiedAthletes", symbol: "⚔" },
  { id: "results", title: "finalStandings", description: "podiumAndOfficialResults", symbol: "♛" },
  { id: "manage", title: "manage", description: "participantsPairingsAndResults", symbol: "⚙" },
];

export function phaseLabel(phase: Phase) {
  return {
    qualification: "qualificationLabel",
    finals: "final",
    qualification_ties: "qualificationTieBreak",
    final_ties: "finalTieBreak",
    tag_ties: "tagTieBreak",
  }[phase];
}

export function formatRankingUnits(units: number, language?: string) {
  return (units / 42).toLocaleString(localeFor(language === "en" ? "en" : "pt"), { maximumFractionDigits: 2 });
}

export function clubLabel(club?: string): string {
  return club?.trim() || "";
}
