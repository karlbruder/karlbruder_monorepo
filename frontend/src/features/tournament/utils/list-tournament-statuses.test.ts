import { describe, expect, it } from "vitest";
import { listTournamentStatuses } from "@/features/tournament/utils/list-tournament-statuses";

const monomachia = {
  name: "Monomachia 2027",
  starts_at: "2027-01-16T03:00:00Z",
  ends_at: "2027-01-17T03:00:00Z",
  registration_opens_on: "2026-12-20",
  registration_closes_on: "2027-01-16",
  is_registration_closed: false,
};

describe("tournament status", () => {
  it("shows registrations open without the upcoming label when registration is open and the start is within three months", () => {
    expect(listTournamentStatuses(monomachia, new Date("2026-12-21T15:00:00Z"))).toEqual([
      "registrationOpen",
    ]);
  });

  it("shows coming soon when the start is within three months and registration has not opened", () => {
    expect(listTournamentStatuses({
      ...monomachia,
      registration_opens_on: "2027-01-02",
    }, new Date("2026-12-21T15:00:00Z"))).toEqual(["upcoming"]);
  });

  it("shows future when the start is more than three months away and registration is not open", () => {
    expect(listTournamentStatuses({
      ...monomachia,
      starts_at: "2027-06-19T12:00:00Z",
      ends_at: "2027-06-19T21:00:00Z",
      registration_opens_on: "2027-04-01",
      registration_closes_on: "2027-06-01",
    }, new Date("2026-12-21T15:00:00Z"))).toEqual(["future"]);
  });

  it("shows future and registrations open together when registration opens more than three months before the start", () => {
    expect(listTournamentStatuses({
      ...monomachia,
      starts_at: "2027-06-19T12:00:00Z",
      ends_at: "2027-06-19T21:00:00Z",
      registration_opens_on: "2026-12-01",
      registration_closes_on: "2027-06-01",
    }, new Date("2026-12-21T15:00:00Z"))).toEqual(["future", "registrationOpen"]);
  });

  it("shows up next and registrations closed after registration closes and before the event starts", () => {
    expect(listTournamentStatuses({
      ...monomachia,
      registration_closes_on: "2026-12-20",
    }, new Date("2026-12-21T15:00:00Z"))).toEqual(["comingSoon", "registrationClosed"]);
  });

  it("shows live without registrations closed while the event is running", () => {
    expect(listTournamentStatuses(monomachia, new Date("2027-01-16T12:00:00Z"))).toEqual(["live"]);
  });

  it("uses whole local days for the tournament start and end", () => {
    const event = { ...monomachia, starts_at: "2027-01-16T15:00:00Z", ends_at: "2027-01-17T15:00:00Z" };
    expect(listTournamentStatuses(event, new Date("2027-01-16T06:00:00Z"))).toEqual(["live"]);
    expect(listTournamentStatuses(event, new Date("2027-01-18T02:00:00Z"))).toEqual(["live"]);
    expect(listTournamentStatuses(event, new Date("2027-01-18T03:00:00Z"))).toEqual(["concluded"]);
  });

  it("shows concluded after the event end", () => {
    expect(listTournamentStatuses(monomachia, new Date("2027-01-18T04:00:00Z"))).toEqual(["concluded"]);
  });

  it("treats a staff closure as up next and registrations closed before the event starts", () => {
    expect(listTournamentStatuses({ ...monomachia, is_registration_closed: true }, new Date("2026-12-21T15:00:00Z"))).toEqual([
      "comingSoon",
      "registrationClosed",
    ]);
  });
});
