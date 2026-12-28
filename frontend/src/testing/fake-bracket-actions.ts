import { vi, type Mock } from "vitest";
import type { PenaltyActions } from "@/features/brackets/staff/types/penalty-actions";
import type { BracketActions } from "@/features/brackets/staff/hooks/use-staff-bracket";
import type { MatchActions } from "@/features/brackets/staff/hooks/use-staff-match";

type Fakes<T extends Record<keyof T, (...args: never[]) => unknown>> = { [K in keyof T]: Mock<T[K]> };

/** A spy that resolves with nothing. Tests only check how it was called. */
const fake = <T extends (...args: never[]) => unknown>() => vi.fn((async () => undefined) as unknown as T);

export const fakeBracketActions = (): Fakes<BracketActions> => ({
  addCompetitor: fake(), addCompetitors: fake(), importRegistrations: fake(), setCompetitorActive: fake(),
  setRoundCount: fake(), finishQualification: fake(), generateRound: fake(), generateFinals: fake(),
  generateTieBreaks: fake(), resolveTieBreak: fake(), publishResults: fake(), invalidatePhase: fake(),
  editPairings: fake(), publishRound: fake(), closeRound: fake(),
});

export const fakeMatchActions = (): Fakes<MatchActions> => ({
  start: fake(), restart: fake(), reopen: fake(), saveResult: fake(), saveVideo: fake(),
});

export const fakePenaltyActions = (): Fakes<PenaltyActions> => ({ create: fake(), update: fake(), remove: fake() });
