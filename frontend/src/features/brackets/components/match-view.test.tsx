import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import type { Match, Penalty, Round } from "@/features/brackets/api/schemas";
import { MatchView } from "@/features/brackets/components/match-view";

const started = "2027-03-01T10:00:00.000Z";
const points = { limbs: 1, torso: 2, head: 3 };

const unstarted = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
const roundOf = (match: Match) => ({ id: 1, number: 1, matches: [match], bye: null, closed: false, published: true, match_time_limit_seconds: 180 } as Round);

const audienceView = (match: Match, extra: { penalties?: Penalty[] } = {}) => render(<LanguageProvider>
  <MatchView m={match} round={roundOf(match)} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} points={points} onBack={() => {}} {...extra} />
</LanguageProvider>);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(new Date("2027-03-01T10:00:30.000Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("gives the audience the match timing without the staff countdown", () => {
  audienceView({ ...unstarted, started_at: started });
  expect(screen.queryByRole("timer")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "+10s" })).not.toBeInTheDocument();
  expect(screen.getByText("Duração", { selector: "dt" })).toBeInTheDocument();
  expect(screen.getByText("0:30", { selector: "dd" })).toBeInTheDocument();
});

it("shows the audience no duration before the match starts", () => {
  audienceView(unstarted);
  expect(screen.queryByText("Duração", { selector: "dt" })).not.toBeInTheDocument();
});

it("shows the audience an unknown marker for an exchange without a time", () => {
  audienceView({ ...unstarted, started_at: started, exchanges: [{ side: "a", kind: "head", occurred_at: null, points: 3, number: 1 }], score_a: 3 });
  expect(screen.getByTitle("Horário desconhecido")).toBeInTheDocument();
});

it("keeps staff guidance, private card reasons and editing controls out of a confirmed audience view", () => {
  const match = { ...unstarted, confirmed: true, score_a: 2, started_at: started, finished_at: "2027-03-01T10:01:30.000Z", exchanges: [{ side: "a" as const, kind: "head" as const, occurred_at: started }] };
  audienceView(match, {
    penalties: [{ id: 1, competitor_id: 1, match_id: 1, phase_id: null, color: "yellow", deduction: 1, reason: "private staff note" }],
  });
  const table = screen.getByRole("table", { name: "Registro da luta" });
  expect(within(table).getAllByRole("row")).toHaveLength(3);
  expect(screen.queryByText("private staff note")).not.toBeInTheDocument();
  expect(screen.queryByText(/^Resultado confirmado\. Placar e assaltos/)).not.toBeInTheDocument();
  expect(screen.getByText("Resultado confirmado", { exact: true })).toBeInTheDocument();
  expect(document.querySelector(".bc-match-result")).toHaveTextContent("Felipe");
  expect(within(table).queryByRole("button")).not.toBeInTheDocument();
  expect(within(table).getAllByRole("row")[2]).toHaveTextContent("Cartão amarelo");
});

it("keeps the private card reason of a confirmed match from the audience", () => {
  const match = { ...unstarted, score_a: 8, score_b: 5, confirmed: true };
  audienceView(match, { penalties: [{ id: 4, competitor_id: 1, match_id: 1, phase_id: null, color: "red", deduction: 3, reason: "staff only" }] });
  expect(screen.queryByText("staff only")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reabrir luta" })).not.toBeInTheDocument();
});
