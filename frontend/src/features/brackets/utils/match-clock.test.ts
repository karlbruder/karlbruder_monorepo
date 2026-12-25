import { describe, expect, it } from "vitest";
import { elapsedSeconds, formatSignedClock, hasReachedDuration, remainingSeconds } from "@/features/brackets/utils/match-clock";

const started = "2027-03-01T10:00:00.000Z";

describe("match clock arithmetic", () => {
  it("counts whole elapsed seconds from the start to now", () => {
    expect(elapsedSeconds(started, Date.parse("2027-03-01T10:00:42.900Z"))).toBe(42);
  });

  it("freezes elapsed time at the finish instead of now", () => {
    expect(elapsedSeconds(started, Date.parse("2027-03-01T10:09:00.000Z"), "2027-03-01T10:01:30.000Z")).toBe(90);
  });

  it("subtracts elapsed time and applies staff additions only to the display value", () => {
    expect(remainingSeconds(180, 150)).toBe(30);
    expect(remainingSeconds(180, 150, 60)).toBe(90);
    expect(remainingSeconds(180, 200)).toBe(-20);
  });

  it("reports the original duration as reached at equality", () => {
    expect(hasReachedDuration(179, 180)).toBe(false);
    expect(hasReachedDuration(180, 180)).toBe(true);
  });

  it("formats negative time with a leading minus sign", () => {
    expect(formatSignedClock(125)).toBe("2:05");
    expect(formatSignedClock(0)).toBe("0:00");
    expect(formatSignedClock(-12)).toBe("-0:12");
    expect(formatSignedClock(-135)).toBe("-2:15");
  });
});
