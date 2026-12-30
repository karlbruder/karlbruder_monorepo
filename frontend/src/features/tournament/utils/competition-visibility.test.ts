import { describe, expect, it } from "vitest";
import type { Tournament } from "@/features/tournament/api/schemas";
import { hasTournamentStarted } from "@/features/tournament/utils/competition-visibility";

describe("tournament visibility by start date", () => {
  const now = new Date("2026-12-29T12:00:00Z");

  it.each([true, false])("opens an internal=%s tournament on its scheduled day", isInternal => {
    const event = { is_internal: isInternal, starts_at: "2026-12-29T20:00:00Z" } as Tournament;
    expect(hasTournamentStarted(event, now)).toBe(true);
    expect(hasTournamentStarted({ ...event, starts_at: "2026-12-30T12:00:00Z" }, now)).toBe(false);
  });
});
