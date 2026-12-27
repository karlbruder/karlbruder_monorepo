import { vi, type Mock } from "vitest";
import type { PenaltyActions } from "@/features/brackets/types/penalty-actions";
import type { BracketActions } from "@/features/brackets/hooks/use-bracket";
import type { MatchActions } from "@/features/brackets/hooks/use-match";

type Fakes<T extends Record<keyof T, (...args: never[]) => unknown>> = { [K in keyof T]: Mock<T[K]> };

/** A spy that resolves with nothing. Tests only check how it was called. */
const fake = <T extends (...args: never[]) => unknown>() => vi.fn((async () => undefined) as unknown as T);

export const fakeBracketActions = (): Fakes<BracketActions> => ({
  addCompetitor: fake(), addCompetitors: fake(), importRegistrations: fake(), setCompetitorActive: fake(),
  setRoundCount: fake(), finishQualification: fake(), generateRound: fake(), generateFinals: fake(),
  generateTieBreaks: fake(), resolveTieBreak: fake(), publishResults: fake(), invalidatePhase: fake(),
  replacePairings: fake(), publishRound: fake(), closeRound: fake(),
});

export const fakeMatchActions = (): Fakes<MatchActions> => ({
  start: fake(), restart: fake(), reopen: fake(), saveResult: fake(), saveVideo: fake(),
});

export const fakePenaltyActions = (): Fakes<PenaltyActions> => ({ create: fake(), update: fake(), remove: fake() });
