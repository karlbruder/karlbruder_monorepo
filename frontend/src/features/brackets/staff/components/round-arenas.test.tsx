import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { ArenaGenerationDialog } from "@/features/brackets/staff/components/arena-generation-dialog";
import { RoundArenaMatches } from "@/features/brackets/components/round-arena-matches";
import { StaffRoundArenaMatches } from "@/features/brackets/staff/components/round-arena-matches";
import { BracketRequestError } from "@/features/brackets/api/request";
import type { Match, Round } from "@/features/brackets/api/schemas";

const arenas = [
  { number: 1, judge_name: "Ana", club: "Karlbrüder" },
  { number: 2, judge_name: "Paulo", club: "Grifo de Fogo" },
  { number: 3, judge_name: "Maria", club: "Stahlfechter" },
];

function match(id: number, arena: number, conflicts = 0): Match {
  return {
    id, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0,
    confirmed: false, video: "", outcome: "normal",
    arena_number: arena, judge_club_conflict_count: conflicts,
  };
}

const round: Round = {
  id: 1,
  number: 1, arenas, matches: [match(1, 1), match(2, 2, 1), match(3, 1)],
  bye: null, published: true, closed: false,
};

afterEach(cleanup);

it("lets staff choose specific arenas and prevents an empty selection", async () => {
  const confirm = vi.fn(async () => {});
  render(<LanguageProvider><ArenaGenerationDialog title="Gerar rodada 1" arenas={arenas}
    initialArenaNumbers={[1, 2, 3]} matchCount={8} busy={false} onClose={() => {}} onConfirm={confirm} /></LanguageProvider>);
  expect(screen.getByText("2–3")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "Selecionar arena 2" }));
  expect(screen.getByText("4", { exact: true })).toBeInTheDocument();
  expect(screen.getByText("Ana")).toBeInTheDocument();
  expect(screen.getByText("Maria")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Gerar lutas" }));
  await waitFor(() => expect(confirm).toHaveBeenCalledWith([1, 3]));
  fireEvent.click(screen.getByRole("checkbox", { name: "Selecionar arena 1" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Selecionar arena 3" }));
  expect(screen.getByRole("button", { name: "Gerar lutas" })).toBeDisabled();
});

it("groups matches by arena, displays unavoidable conflicts and filters the queues", () => {
  render(<LanguageProvider><StaffRoundArenaMatches round={round} renderMatch={m => <button key={m.id}>m{m.id}</button>} /></LanguageProvider>);
  const first = screen.getByRole("region", { name: "Arena 1" });
  const second = screen.getByRole("region", { name: "Arena 2" });
  expect(within(first).getByText("m1")).toBeInTheDocument();
  expect(within(first).getByText("m3")).toBeInTheDocument();
  expect(within(second).getByText("m2")).toBeInTheDocument();
  expect(within(second).getByText("Conflito de clube")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: "Visualizar" }), { target: { value: "2" } });
  expect(screen.queryByRole("region", { name: "Arena 1" })).not.toBeInTheDocument();
  expect(screen.getByText("m2")).toBeInTheDocument();
});

it("does not show staff diagnostics in a public queue", () => {
  render(<LanguageProvider><RoundArenaMatches round={round} renderMatch={m => <button key={m.id}>m{m.id}</button>} /></LanguageProvider>);
  expect(screen.queryByText("Paulo")).not.toBeInTheDocument();
  expect(screen.queryByText("Conflito de clube")).not.toBeInTheDocument();
  expect(screen.getByText("m2")).toBeInTheDocument();
});

it("translates arena errors and controls into English without exposing unknown errors", async () => {
  window.localStorage.setItem("registrationLanguage", "en");
  const { LanguageProvider } = await import("@/components/language-provider");
  const confirm = vi.fn().mockRejectedValueOnce(new BracketRequestError("invalid_arena_selection", 409));
  render(<LanguageProvider><ArenaGenerationDialog title="Generate round" arenas={arenas}
    initialArenaNumbers={[1]} busy={false} onClose={() => {}} onConfirm={confirm} /></LanguageProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Generate matches" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Select distinct arenas configured for this tournament.");
  confirm.mockRejectedValueOnce(new Error("secret server detail"));
  fireEvent.click(screen.getByRole("button", { name: "Generate matches" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not complete the operation. Please try again.");
  expect(screen.queryByText("secret server detail")).not.toBeInTheDocument();
  window.localStorage.removeItem("registrationLanguage");
});
