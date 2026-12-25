import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { MatchTiming } from "@/features/brackets/components/match-timing";

const started = "2027-03-01T10:00:00.000Z";
const finished = "2027-03-01T10:01:30.000Z";

beforeEach(() => {
  window.localStorage.setItem("registrationLanguage", "en");
});

afterEach(() => {
  cleanup();
  window.localStorage.removeItem("registrationLanguage");
  vi.useRealTimers();
});

it("counts the duration up from the start while the match runs", () => {
  const { rerender } = render(<LanguageProvider><MatchTiming startedAt={started} now={Date.parse("2027-03-01T10:00:42.000Z")} /></LanguageProvider>);
  expect(screen.getByText("0:42", { selector: "dd" })).toBeInTheDocument();
  rerender(<LanguageProvider><MatchTiming startedAt={started} now={Date.parse("2027-03-01T10:03:05.000Z")} /></LanguageProvider>);
  expect(screen.getByText("3:05", { selector: "dd" })).toBeInTheDocument();
});

it("freezes the duration at the finish and ignores later clock time", () => {
  render(<LanguageProvider><MatchTiming startedAt={started} finishedAt={finished} now={Date.parse("2027-03-01T10:20:00.000Z")} /></LanguageProvider>);
  expect(screen.getByText("1:30", { selector: "dd" })).toBeInTheDocument();
  expect(screen.getByText("Finish", { selector: "dt" })).toBeInTheDocument();
});

it("shows not finished until the finish is recorded", () => {
  render(<LanguageProvider><MatchTiming startedAt={started} now={Date.parse("2027-03-01T10:00:10.000Z")} /></LanguageProvider>);
  expect(screen.getByText("Not finished")).toBeInTheDocument();
});
