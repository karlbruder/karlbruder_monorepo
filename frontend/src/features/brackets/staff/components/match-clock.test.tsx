import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { MatchClock } from "@/features/brackets/staff/components/match-clock";

afterEach(() => cleanup());

const started = "2027-03-01T10:00:00.000Z";
const at = (iso: string) => Date.parse(iso);

const renderClock = (props: Partial<Parameters<typeof MatchClock>[0]> = {}) => render(
  <LanguageProvider>
    <MatchClock startedAt={started} durationSeconds={180} now={at("2027-03-01T10:00:30.000Z")} adjustable={true} disabled={false} {...props} />
  </LanguageProvider>,
);

it("shows the remaining time derived from the start", () => {
  renderClock();
  expect(screen.getByRole("timer", { name: "Cronômetro da luta" })).toHaveTextContent("2:30");
});

it("shows a negative remaining time below zero", () => {
  renderClock({ now: at("2027-03-01T10:03:12.000Z") });
  expect(screen.getByRole("timer")).toHaveTextContent("-0:12");
});

it("adds local display time without changing the elapsed time", () => {
  renderClock();
  fireEvent.click(screen.getByRole("button", { name: "+1 min" }));
  expect(screen.getByRole("timer")).toHaveTextContent("3:30");
  fireEvent.click(screen.getByRole("button", { name: "+10s" }));
  expect(screen.getByRole("timer")).toHaveTextContent("3:40");
});

it("hides the additions when the clock is not adjustable", () => {
  renderClock({ adjustable: false });
  expect(screen.queryByRole("button", { name: "+10s" })).not.toBeInTheDocument();
});

it("freezes the display at the saved finish time", () => {
  renderClock({ finishedAt: "2027-03-01T10:01:00.000Z", now: at("2027-03-01T10:20:00.000Z"), adjustable: false });
  expect(screen.getByRole("timer")).toHaveTextContent("2:00");
});

it("ignores local additions once the match has finished", () => {
  const { rerender } = renderClock();
  fireEvent.click(screen.getByRole("button", { name: "+1 min" }));
  rerender(
    <LanguageProvider>
      <MatchClock startedAt={started} finishedAt="2027-03-01T10:00:30.000Z" durationSeconds={180} now={at("2027-03-01T10:05:00.000Z")} adjustable={false} disabled={false} />
    </LanguageProvider>,
  );
  expect(screen.getByRole("timer")).toHaveTextContent("2:30");
});
