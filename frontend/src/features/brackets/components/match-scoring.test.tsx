import { act as reactAct, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import type { Match, Round } from "@/features/brackets/api/competition";
import { MatchDetail } from "@/features/brackets/components/match-detail";

const started = "2027-03-01T10:00:00.000Z";
const points = { limbs: 1, torso: 2, head: 3 };

const unstarted = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
const roundOf = (match: Match) => ({ number: 1, matches: [match], bye: null, closed: false, published: true, match_time_limit_seconds: 180 } as Round);

const renderScoring = (ui: ReactElement) => render(<LanguageProvider>{ui}</LanguageProvider>);

const scoring = (match: Match, act = vi.fn(async () => {})) => renderScoring(
  <MatchDetail m={match} round={roundOf(match)} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={act} busy={false} close={() => {}} points={points} />,
);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(new Date("2027-03-01T10:00:30.000Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("disables exchanges and confirmation until Start is recorded", async () => {
  const act = vi.fn(async () => {});
  scoring(unstarted, act);
  expect(screen.getAllByRole("button", { name: /^Cabeça/ })[0]).toBeDisabled();
  expect(screen.getByRole("button", { name: "Confirmar resultado" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Iniciar luta" }));
  expect(act).toHaveBeenCalledWith(expect.objectContaining({ action: "start_match", match_id: 1 }));
});

it("keeps the match unstarted when the Start request fails", async () => {
  const act = vi.fn(async () => { throw new Error("network"); });
  scoring(unstarted, act);
  fireEvent.click(screen.getByRole("button", { name: "Iniciar luta" }));
  await reactAct(async () => {});
  expect(screen.getAllByRole("button", { name: /^Cabeça/ })[0]).toBeDisabled();
  expect(screen.getByRole("button", { name: "Iniciar luta" })).toBeEnabled();
  expect(screen.queryByText("Em andamento")).not.toBeInTheDocument();
});

it("shows a started match as in progress with a countdown from the start", () => {
  scoring({ ...unstarted, started_at: started });
  expect(screen.getByRole("timer")).toHaveTextContent("2:30");
  expect(screen.getByText("Em andamento")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: /^Cabeça/ })[0]).toBeEnabled();
});

it("shows a negative countdown after the original duration and keeps additions local", () => {
  vi.setSystemTime(new Date("2027-03-01T10:03:12.000Z"));
  scoring({ ...unstarted, started_at: started });
  expect(screen.getByRole("timer")).toHaveTextContent("-0:12");
  fireEvent.click(screen.getByRole("button", { name: "+1 min" }));
  expect(screen.getByRole("timer")).toHaveTextContent("0:48");
});

it("auto-checks expiry at the original duration and keeps a manual uncheck", () => {
  vi.setSystemTime(new Date("2027-03-01T10:03:00.000Z"));
  scoring({ ...unstarted, started_at: started });
  const expiry = screen.getByRole("checkbox", { name: "Encerramento por tempo" });
  expect(expiry).toBeChecked();
  fireEvent.click(expiry);
  expect(expiry).not.toBeChecked();
  reactAct(() => { vi.advanceTimersByTime(5000); });
  expect(expiry).not.toBeChecked();
});

it("does not auto-check expiry before the original duration", () => {
  scoring({ ...unstarted, started_at: started });
  expect(screen.getByRole("checkbox", { name: "Encerramento por tempo" })).not.toBeChecked();
});

it("freezes the countdown at the saved finish", () => {
  vi.setSystemTime(new Date("2027-03-01T10:20:00.000Z"));
  scoring({
    ...unstarted, exchanges: [{ side: "a", kind: "head", occurred_at: null, points: 3, number: 1 }], score_a: 3,
    confirmed: true, started_at: started, finished_at: "2027-03-01T10:01:30.000Z",
  });
  expect(screen.getByRole("timer")).toHaveTextContent("1:30");
  expect(screen.queryByRole("button", { name: "+10s" })).not.toBeInTheDocument();
});

it("stamps an exchange with its click time even when the save is still pending", () => {
  const act = vi.fn(() => new Promise<void>(() => {}));
  scoring({ ...unstarted, started_at: started }, act);
  fireEvent.click(screen.getAllByRole("button", { name: /^Cabeça/ })[0]);
  vi.setSystemTime(new Date("2027-03-01T10:05:00.000Z"));
  fireEvent.click(screen.getByRole("button", { name: "Salvar placar provisório" }));
  expect(act).toHaveBeenCalledWith(expect.objectContaining({
    action: "save_match",
    exchanges: [{ side: "a", kind: "head", occurred_at: "2027-03-01T10:00:30.000Z" }],
  }));
});

it("sends an offset correction as the matching instant and an empty field as unknown", () => {
  const act = vi.fn(async () => {});
  scoring({ ...unstarted, started_at: started, exchanges: [{ side: "a", kind: "head", occurred_at: "2027-03-01T10:00:50.000Z" }] }, act);
  fireEvent.click(screen.getByRole("button", { name: "Editar assalto 1" }));
  const time = screen.getByRole("textbox", { name: "Tempo do assalto 1, segundos desde o início" });
  expect(time).toHaveValue("50");
  fireEvent.change(time, { target: { value: "65" } });
  fireEvent.click(screen.getByRole("button", { name: "Aplicar alteração" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar placar provisório" }));
  expect(act).toHaveBeenLastCalledWith(expect.objectContaining({
    exchanges: [{ side: "a", kind: "head", occurred_at: "2027-03-01T10:01:05.000Z" }],
  }));
  fireEvent.click(screen.getByRole("button", { name: "Editar assalto 1" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Tempo do assalto 1, segundos desde o início" }), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Aplicar alteração" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar placar provisório" }));
  expect(act).toHaveBeenLastCalledWith(expect.objectContaining({
    exchanges: [{ side: "a", kind: "head", occurred_at: null }],
  }));
});

it("accepts a negative offset before the start", () => {
  const act = vi.fn(async () => {});
  scoring({ ...unstarted, started_at: started, exchanges: [{ side: "a", kind: "head", occurred_at: "2027-03-01T10:00:50.000Z" }] }, act);
  fireEvent.click(screen.getByRole("button", { name: "Editar assalto 1" }));
  const time = screen.getByRole("textbox", { name: "Tempo do assalto 1, segundos desde o início" });
  fireEvent.change(time, { target: { value: "-5" } });
  fireEvent.click(screen.getByRole("button", { name: "Aplicar alteração" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar placar provisório" }));
  expect(act).toHaveBeenLastCalledWith(expect.objectContaining({
    exchanges: [{ side: "a", kind: "head", occurred_at: "2027-03-01T09:59:55.000Z" }],
  }));
});

it("does not treat a server-formatted time with the same instant as an unsaved change", () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const match = { ...unstarted, started_at: started, exchanges: [{ side: "a" as const, kind: "head" as const, occurred_at: "2027-03-01T10:00:50.000Z" }] };
  const { rerender } = render(<LanguageProvider><MatchDetail m={match} round={roundOf(match)} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={vi.fn(async () => {})} busy={false} close={() => {}} points={points} /></LanguageProvider>);
  rerender(<LanguageProvider><MatchDetail m={{ ...match, exchanges: [{ ...match.exchanges[0], occurred_at: "2027-03-01T10:00:50+00:00" }] }} round={roundOf(match)} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={vi.fn(async () => {})} busy={false} close={() => {}} points={points} /></LanguageProvider>);
  fireEvent.click(screen.getByRole("button", { name: /Voltar à competição/ }));
  expect(confirm).not.toHaveBeenCalled();
});

it("gives each card the time of its own press, including after a failed save", async () => {
  vi.setSystemTime(new Date("2027-03-01T10:00:30.000Z"));
  const mutatePenalty = vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValue(undefined);
  const match = { ...unstarted, started_at: started };
  render(<LanguageProvider><MatchDetail m={match} round={roundOf(match)} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={vi.fn(async () => {})} busy={false} close={() => {}} points={points} penalties={[]} mutatePenalty={mutatePenalty} /></LanguageProvider>);
  const warning = screen.getByRole("button", { name: "Aviso para Felipe (atleta A)" });
  fireEvent.click(warning);
  await reactAct(async () => {});
  vi.setSystemTime(new Date("2027-03-01T10:02:00.000Z"));
  fireEvent.click(warning);
  await reactAct(async () => {});
  expect(mutatePenalty).toHaveBeenCalledTimes(2);
  expect(mutatePenalty.mock.calls[0][0].body.issued_at).toBe("2027-03-01T10:00:30.000Z");
  expect(mutatePenalty.mock.calls[1][0].body.issued_at).toBe("2027-03-01T10:02:00.000Z");
});

it("shows Restart, not an enabled Start, for a reopened absence", () => {
  const match = { ...unstarted, finished_at: "2027-03-01T10:00:10.000Z", outcome: "a_absent" } as Match;
  scoring(match, vi.fn(async () => {}));
  expect(screen.getByRole("button", { name: "Reiniciar luta" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Iniciar luta" })).toBeDisabled();
});

const audienceView = (match: Match) => renderScoring(
  <MatchDetail m={match} round={roundOf(match)} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin={false} act={vi.fn(async () => {})} busy={false} close={() => {}} points={points} />,
);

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

it("restarts a started match after the staff confirmation", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  const act = vi.fn(async () => {});
  scoring({ ...unstarted, started_at: started }, act);
  await reactAct(async () => { fireEvent.click(screen.getByRole("button", { name: "Reiniciar luta" })); });
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining("trocas, cartões e horários"));
  expect(act).toHaveBeenCalledWith(expect.objectContaining({ action: "restart_match", match_id: 1 }));
});

it("does not restart when the staff decline the confirmation", () => {
  vi.spyOn(window, "confirm").mockReturnValue(false);
  const act = vi.fn(async () => {});
  scoring({ ...unstarted, started_at: started }, act);
  fireEvent.click(screen.getByRole("button", { name: "Reiniciar luta" }));
  expect(act).not.toHaveBeenCalled();
});

it("clears the scored exchanges on screen after a restart", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const { container } = scoring({ ...unstarted, started_at: started, exchanges: [{ side: "a", kind: "head", occurred_at: started, points: 3, number: 1 }], score_a: 3 });
  expect(container.querySelector(".bc-side-a strong")).toHaveTextContent("3");
  await reactAct(async () => { fireEvent.click(screen.getByRole("button", { name: "Reiniciar luta" })); });
  expect(container.querySelector(".bc-side-a strong")).toHaveTextContent("0");
  expect(screen.getByText("Luta reiniciada. Inicie-a novamente antes de pontuar.")).toBeInTheDocument();
});

it("hides the restart for a confirmed match until it is reopened", () => {
  scoring({ ...unstarted, confirmed: true, started_at: started, finished_at: "2027-03-01T10:01:30.000Z" });
  expect(screen.queryByRole("button", { name: "Reiniciar luta" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Reabrir luta" })).toBeInTheDocument();
});

it("edits the athlete and target in a dialog and saves the recalculated exchange", () => {
  const act = vi.fn(async () => {});
  scoring({ ...unstarted, started_at: started, exchanges: [{ side: "a", kind: "head", occurred_at: started }] }, act);
  expect(screen.getByRole("columnheader", { name: "Ação" })).toBeInTheDocument();
  expect(screen.getAllByRole("columnheader", { name: "Ações" })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Editar assalto 1" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Alvo" }), { target: { value: "limbs" } });
  fireEvent.change(screen.getByRole("combobox", { name: "Atleta" }), { target: { value: "b" } });
  expect(screen.getByRole("spinbutton", { name: "Pontos" })).toHaveValue(1);
  expect(screen.getByRole("spinbutton", { name: "Pontos" })).toHaveAttribute("readonly");
  expect(act).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Aplicar alteração" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Salvar placar provisório" }));
  expect(act).toHaveBeenCalledWith(expect.objectContaining({ exchanges: [{ side: "b", kind: "limbs", occurred_at: started }] }));
});

it("discards cancelled exchange edits and assigns no athlete to a non-scoring exchange", () => {
  const act = vi.fn(async () => {});
  scoring({ ...unstarted, started_at: started, exchanges: [{ side: "a", kind: "head", occurred_at: started }] }, act);
  fireEvent.click(screen.getByRole("button", { name: "Editar assalto 1" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Alvo" }), { target: { value: "none" } });
  expect(screen.getByRole("combobox", { name: "Atleta" })).toHaveValue("none");
  expect(screen.getByRole("spinbutton", { name: "Pontos" })).toHaveValue(0);
  fireEvent.click(screen.getAllByRole("button", { name: "Cancelar edição" })[0]);
  fireEvent.click(screen.getByRole("button", { name: "Editar assalto 1" }));
  expect(screen.getByRole("combobox", { name: "Alvo" })).toHaveValue("head");
  fireEvent.change(screen.getByRole("combobox", { name: "Alvo" }), { target: { value: "inconclusive" } });
  fireEvent.click(screen.getByRole("button", { name: "Aplicar alteração" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar placar provisório" }));
  expect(act).toHaveBeenCalledWith(expect.objectContaining({ exchanges: [{ side: "none", kind: "inconclusive", occurred_at: started }] }));
});

it("combines exchanges and cards by time while editing the original exchange number", () => {
  const act = vi.fn(async () => {});
  const match = { ...unstarted, started_at: started, exchanges: [
    { side: "a" as const, kind: "head" as const, occurred_at: "2027-03-01T10:00:50.000Z" },
    { side: "b" as const, kind: "limbs" as const, occurred_at: "2027-03-01T10:00:10.000Z" },
  ] };
  renderScoring(<MatchDetail m={match} round={roundOf(match)} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={act} busy={false} close={() => {}} points={points}
    penalties={[{ id: 1, competitor_id: 1, match_id: 1, phase_id: null, color: "yellow", deduction: 1, issued_at: "2027-03-01T10:00:20.000Z" }]}
    mutatePenalty={vi.fn(async () => {})} />);
  const table = screen.getByRole("table", { name: "Registro da luta" });
  expect(screen.getAllByRole("table")).toHaveLength(1);
  const rows = within(table).getAllByRole("row").slice(1);
  expect(rows[0]).toHaveTextContent("Assalto 2");
  expect(rows[1]).toHaveTextContent("Cartão amarelo");
  expect(rows[2]).toHaveTextContent("Assalto 1");
  fireEvent.click(within(rows[0]).getByRole("button", { name: "Editar assalto 2" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Alvo" }), { target: { value: "torso" } });
  fireEvent.click(screen.getByRole("button", { name: "Aplicar alteração" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar placar provisório" }));
  expect(act).toHaveBeenCalledWith(expect.objectContaining({ exchanges: [match.exchanges[0], { ...match.exchanges[1], kind: "torso" }] }));
});

it("keeps private card reasons and editing controls out of the audience's combined log", () => {
  const match = { ...unstarted, started_at: started, exchanges: [{ side: "a" as const, kind: "head" as const, occurred_at: started }] };
  renderScoring(<MatchDetail m={match} round={roundOf(match)} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin={false} act={vi.fn(async () => {})} busy={false} close={() => {}} points={points}
    penalties={[{ id: 1, competitor_id: 1, match_id: 1, phase_id: null, color: "yellow", deduction: 1, reason: "private staff note" }]} />);
  const table = screen.getByRole("table", { name: "Registro da luta" });
  expect(within(table).getAllByRole("row")).toHaveLength(3);
  expect(screen.queryByText("private staff note")).not.toBeInTheDocument();
  expect(within(table).queryByRole("button")).not.toBeInTheDocument();
  expect(within(table).getAllByRole("row")[2]).toHaveTextContent("Cartão amarelo");
});

it.each([
  ["Double", "double"], ["Afterblow", "afterblow"], ["Inconclusivo", "inconclusive"], ["Ringout", "ringout"],
])("records %s as a zero-point exchange that reaches and respects the limit", (label, kind) => {
  const act = vi.fn(async () => {});
  const match = { ...unstarted, started_at: started, exchanges: Array.from({ length: 6 }, () => ({ side: "none" as const, kind: "none" as const, occurred_at: started })) };
  scoring(match, act);
  fireEvent.click(screen.getByRole("button", { name: label }));
  expect(screen.getByText("7 de 7 assaltos")).toBeInTheDocument();
  for (const name of ["Double", "Afterblow", "Inconclusivo", "Ringout"]) expect(screen.getByRole("button", { name })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Reiniciar assalto" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Confirmar resultado" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Salvar placar provisório" }));
  expect(act).toHaveBeenCalledWith(expect.objectContaining({ exchanges: [...match.exchanges, { side: "none", kind, occurred_at: "2027-03-01T10:00:30.000Z" }] }));
});
