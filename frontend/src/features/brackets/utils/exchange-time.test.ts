import { describe, expect, it } from "vitest";
import { actionTimeLabel, instantAtOffset, offsetSeconds, sameInstant, sameTimedActions } from "@/features/brackets/utils/exchange-time";

const started = "2027-03-01T10:00:00.000Z";

describe("action time arithmetic", () => {
  it("reads an instant as a signed offset from the start", () => {
    expect(offsetSeconds(started, "2027-03-01T10:01:05.000Z")).toBe(65);
    expect(offsetSeconds(started, "2027-03-01T09:59:55.000Z")).toBe(-5);
  });

  it("builds the whole-second instant for an offset", () => {
    expect(instantAtOffset(started, -5)).toBe("2027-03-01T09:59:55.000Z");
  });

  it("treats the same instant in another format as equal", () => {
    expect(sameInstant("2027-03-01T10:00:50.000Z", "2027-03-01T10:00:50+00:00")).toBe(true);
    expect(sameInstant("2027-03-01T10:00:50.123456+00:00", "2027-03-01T10:00:50.123Z")).toBe(true);
    expect(sameInstant("2027-03-01T10:00:50.000Z", null)).toBe(false);
    expect(sameInstant(null, undefined)).toBe(true);
  });

  it("compares timed actions by side, kind and instant", () => {
    const saved = [{ side: "a", kind: "head", occurred_at: "2027-03-01T10:00:50.000Z" }];
    expect(sameTimedActions([{ side: "a", kind: "head", occurred_at: "2027-03-01T10:00:50+00:00" }], saved)).toBe(true);
    expect(sameTimedActions([{ side: "a", kind: "torso", occurred_at: "2027-03-01T10:00:50.000Z" }], saved)).toBe(false);
    expect(sameTimedActions([], saved)).toBe(false);
  });

  it("labels an unknown time as no label and a known time as its offset", () => {
    expect(actionTimeLabel(started, null, "pt")).toBeNull();
    expect(actionTimeLabel(started, "2027-03-01T10:01:05.000Z", "pt")).toBe("1:05");
    expect(actionTimeLabel(started, "2027-03-01T09:59:55.000Z", "pt")).toBe("-0:05");
  });
});
