import { act, cleanup, fireEvent, render as renderWithTestingLibrary, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import * as bracketApi from "@/features/brackets/api/bracket";
import type { Bracket, Match, Round } from "@/features/brackets/api/schemas";
import { TournamentBracket } from "@/features/brackets/components/tournament-bracket";
import { BracketManage } from "@/features/brackets/components/bracket-manage";
import { MatchDetail } from "@/features/brackets/components/match-detail";
import { BracketRanking } from "@/features/brackets/components/bracket-ranking";
import { LanguageProvider } from "@/components/language-provider";
import { fakeBracketActions, fakeMatchActions, fakePenaltyActions } from "@/testing/fake-bracket-actions";

const render = (ui: ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithTestingLibrary(ui, {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}><LanguageProvider>{children}</LanguageProvider></QueryClientProvider>,
  });
};

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("explains when earlier final rounds must close and shows publication errors beside the action", async () => {
  const actions = fakeBracketActions();
  const publish = actions.publishRound.mockRejectedValue(new Error("Não foi possível publicar esta rodada."));
  const data = {
    revision: 1, available_arenas: [], disciplines: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [], qualification: [{ id: 1, number: 1, matches: [], bye: null, closed: true, published: true }],
      finals: [1, 2, 3].map(number => ({ id: number, number, matches: [], bye: null, closed: false, published: false })),
      qualification_ties: [], final_ties: [], qualification_round_count: 1, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Bracket;
  const view = (current: Bracket) => <MemoryRouter><BracketManage id={1} admin="staff" data={current} actions={actions} busy={false} openMatch={() => {}} penaltyActions={fakePenaltyActions()} /></MemoryRouter>;
  const { rerender } = render(view(data));
  const round = (number: number) => screen.getByText(`Final · Rodada ${number}`).closest(".bc-round-admin") as HTMLElement;
  expect(within(round(1)).getByRole("button", { name: "Publicar rodada" })).toBeEnabled();
  const disabled = within(round(2)).getByRole("button", { name: "Publicar rodada" });
  expect(disabled).toBeDisabled();
  expect(disabled.parentElement).toHaveAttribute("title", "Encerre a rodada 1 desta fase antes de publicar esta rodada.");
  expect(within(round(3)).getByText("Encerre a rodada 1 desta fase antes de publicar esta rodada.")).toBeInTheDocument();
  fireEvent.click(disabled);
  expect(publish).not.toHaveBeenCalled();
  const updated = { ...data, state: { ...data.state, finals: data.state.finals.map(r => r.number === 1 ? { ...r, closed: true, published: true } : r) } };
  rerender(view(updated));
  expect(within(round(2)).getByRole("button", { name: "Publicar rodada" })).toBeEnabled();
  expect(within(round(3)).getByText("Encerre a rodada 2 desta fase antes de publicar esta rodada.")).toBeInTheDocument();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  fireEvent.click(within(round(2)).getByRole("button", { name: "Publicar rodada" }));
  expect(await within(round(2)).findByRole("alert")).toHaveTextContent("Não foi possível concluir a operação. Tente novamente.");
});

it("applies and adjusts a fighter's card deductions directly", async () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [{ side: "a", kind: "head", occurred_at: null }, { side: "a", kind: "head", occurred_at: null }, { side: "a", kind: "torso", occurred_at: null }], score_a: -1, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const actions = fakeMatchActions();
  const penaltyActions = fakePenaltyActions();
  const penalties = [
    { id: 11, competitor_id: 1, match_id: 1, phase_id: null, color: "yellow" as const, deduction: 3 },
    { id: 12, competitor_id: 1, match_id: 1, phase_id: null, color: "yellow" as const, deduction: 3 },
    { id: 13, competitor_id: 1, match_id: 1, phase_id: null, color: "yellow" as const, deduction: 3 },
  ];
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin actions={actions} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} penalties={penalties} penaltyActions={penaltyActions} />);
  expect(screen.getByRole("status", { name: "Placar da luta" })).toHaveTextContent("-1:0");
  expect(screen.getAllByText("Cartão amarelo")).toHaveLength(3);
  fireEvent.click(screen.getByRole("button", { name: "Aplicar cartão amarelo para Felipe (atleta A): 2 pontos" }));
  await waitFor(() => expect(penaltyActions.create).toHaveBeenCalledWith(
    expect.objectContaining({ competitor_id: 1, color: "yellow", deduction: 2, reason: null, issued_at: expect.any(String) }),
  ));
  const recordedCards = screen.getByRole("heading", { name: "Registro da luta" }).closest(".bc-action-log") as HTMLElement;
  fireEvent.click(within(recordedCards).getAllByRole("button", { name: "Editar penalidade" })[0]);
  expect(within(recordedCards).queryByRole("button", { name: "Desclassificar Felipe (atleta A)" })).not.toBeInTheDocument();
  expect(within(recordedCards).queryByRole("button", { name: "Aviso para Felipe (atleta A)" })).not.toBeInTheDocument();
  const editDialog = screen.getByRole("dialog", { name: "Editar penalidade" });
  fireEvent.click(within(editDialog).getByRole("button", { name: "1 ponto" }));
  fireEvent.change(within(editDialog).getByLabelText("Motivo da penalidade"), { target: { value: "staff note" } });
  fireEvent.click(within(editDialog).getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(penaltyActions.update).toHaveBeenCalledWith(11, { deduction: 1, reason: "staff note" }));
  expect(actions.saveResult).not.toHaveBeenCalled();
});

it("blocks generation for an unsaved invalid count and confirms early qualification completion", async () => {
  const actions = fakeBracketActions();
  const data = {
    revision: 1, available_arenas: [], disciplines: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [0, 1, 2, 3].map(i => ({ id: i, name: `Atleta ${i}`, club: `Escola ${i}`, active: true })),
      qualification: [{ id: 1, number: 1, matches: [], bye: null, closed: true, published: true }], finals: [],
      qualification_ties: [], final_ties: [], qualification_round_count: 2, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Bracket;
  render(<MemoryRouter><BracketManage id={1} admin="staff" data={data} actions={actions} busy={false} openMatch={() => {}} penaltyActions={fakePenaltyActions()} /></MemoryRouter>);
  const input = screen.getByRole("textbox", { name: "Quantidade de rodadas classificatórias" });
  fireEvent.change(input, { target: { value: "1.5" } });
  expect(screen.getByRole("alert")).toHaveTextContent("número inteiro");
  expect(screen.getByRole("button", { name: "Gerar próxima rodada" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Descartar alteração" }));
  expect(screen.getByRole("button", { name: "Gerar próxima rodada" })).toBeEnabled();
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  const finish = screen.getByRole("button", { name: "Encerrar classificatória antecipadamente" });
  fireEvent.click(finish);
  expect(actions.finishQualification).not.toHaveBeenCalled();
  fireEvent.click(finish);
  await waitFor(() => expect(actions.finishQualification).toHaveBeenCalled());
  expect(confirm).toHaveBeenCalledTimes(2);
});

it("sends the selected arena numbers when generating a final", async () => {
  const actions = fakeBracketActions();
  const data = {
    revision: 1, available_arenas: [1, 2, 3].map(number => ({ number, club: "Clube", judge_name: "Juiz" })), disciplines: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [0, 1, 2, 3].map(i => ({ id: i, name: `Atleta ${i}`, club: `Escola ${i}`, active: true })),
      qualification: [{ id: 1, number: 1, matches: [], bye: null, closed: true, published: true }], finals: [],
      qualification_ties: [], final_ties: [], qualification_round_count: 1, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Bracket;
  render(<MemoryRouter><BracketManage id={1} admin="staff" data={data} actions={actions} busy={false} openMatch={() => {}} penaltyActions={fakePenaltyActions()} /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Gerar fase final" }));
  expect(screen.getByRole("checkbox", { name: "Selecionar arena 1" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Selecionar arena 2" })).not.toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Selecionar arena 3" })).not.toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "Selecionar arena 1" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Selecionar arena 3" }));
  fireEvent.click(screen.getByRole("button", { name: "Gerar lutas" }));
  await waitFor(() => expect(actions.generateFinals).toHaveBeenCalledWith({ arena_numbers: [3] }));
});

it("selects all configured arenas by default for a qualification round", () => {
  const data = {
    revision: 1, available_arenas: [1, 2, 3].map(number => ({ number, club: "Clube", judge_name: "Juiz" })), disciplines: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [0, 1, 2, 3].map(i => ({ id: i, name: `Atleta ${i}`, club: `Escola ${i}`, active: true })),
      qualification: [{ id: 1, number: 1, matches: [], bye: null, closed: true, published: true, arenas: [{ number: 2 }] }], finals: [],
      qualification_ties: [], final_ties: [], qualification_round_count: 2, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Bracket;
  render(<MemoryRouter><BracketManage id={1} admin="staff" data={data} actions={fakeBracketActions()} busy={false} openMatch={() => {}} penaltyActions={fakePenaltyActions()} /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Gerar próxima rodada" }));
  for (const number of [1, 2, 3]) expect(screen.getByRole("checkbox", { name: `Selecionar arena ${number}` })).toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "Selecionar arena 2" }));
  expect(screen.getByRole("checkbox", { name: "Selecionar arena 2" })).not.toBeChecked();
});

it("keeps the public results visible during a background refresh and displays new results", async () => {
  const data = {
    revision: 1, disciplines: [],
    state: { points: { limbs: 1, torso: 3, head: 3 }, participants: [], qualification: [], finals: [], qualification_ties: [], final_ties: [], qualification_round_count: 2, completed: false, published: false },
    standings: [], final_standings: [], round_standings: {},
  } as Bracket;
  vi.spyOn(bracketApi, "getOverview").mockResolvedValue({ id: 1, name: "Torneio", description: null, location: null, starts_at: "2026-01-01", disciplines: [{ discipline: "longsword", points: data.state.points }] });
  let resolveRefresh!: (value: Bracket) => void;
  const pendingRefresh = new Promise<Bracket>(resolve => { resolveRefresh = resolve; });
  vi.spyOn(bracketApi, "getBracket").mockResolvedValueOnce(data).mockReturnValueOnce(pendingRefresh);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/tournaments/1?view=qualification&discipline=longsword"]}><TournamentBracket id={1} viewerKey="guest" /></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText("Nenhuma luta disponível ainda.")).toBeInTheDocument();
  let refresh!: Promise<void>;
  act(() => { refresh = client.refetchQueries({ queryKey: ["bracket", 1, "longsword"] }); });
  await waitFor(() => expect(bracketApi.getBracket).toHaveBeenCalledTimes(2));
  expect(screen.getByText("Nenhuma luta disponível ainda.")).toBeInTheDocument();
  expect(screen.queryByText("Atualizando...")).not.toBeInTheDocument();
  await act(async () => { resolveRefresh({ ...data, state: { ...data.state, qualification: [{ id: 1, number: 1, matches: [], bye: null, closed: false, published: true }] } }); await refresh; });
  expect(await screen.findByText("Rodada 1")).toBeInTheDocument();
  client.clear();
});

it("uses the configured match duration for regular and tie-break rounds", () => {
  const startedAt = new Date().toISOString();
  const occurredAt = new Date(Date.parse(startedAt) + 150_000).toISOString();
  const match = { id: 1, a: 1, b: 2, started_at: startedAt, exchanges: [{ side: "a", kind: "limbs", occurred_at: occurredAt }], score_a: 1, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const props = { m: match, round, names: { 1: "Ana", 2: "Bia" }, clubs: {}, admin: true, actions: fakeMatchActions(), busy: false, close: () => {}, points: { limbs: 1, torso: 3, head: 3 }, timeLimit: 240 };
  const { rerender } = render(<MatchDetail {...props} phase="qualification" />);
  expect(screen.getByRole("timer")).toHaveTextContent("4:00");
  fireEvent.click(screen.getByRole("button", { name: "Editar assalto 1" }));
  expect(screen.getByLabelText("Tempo do assalto 1, segundos desde o início")).toHaveValue("150");
  fireEvent.click(screen.getAllByRole("button", { name: "Cancelar edição" })[0]);
  rerender(<MatchDetail {...props} phase="qualification_ties" />);
  expect(screen.getByRole("timer")).toHaveTextContent("4:00");
});

it("reopens a confirmed match and keeps audience penalty context private", async () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 8, score_b: 5, confirmed: true, video: "", outcome: "normal" } as Match;
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const actions = fakeMatchActions();
  const penalties = [{ id: 4, competitor_id: 1, match_id: 1, phase_id: null, color: "red" as const, deduction: 3, reason: "staff only" }];
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  const { rerender } = render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Ana", 2: "Bia" }} clubs={{}} admin actions={actions} busy={false} close={() => {}} points={{ limbs: 1, torso: 3, head: 3 }} penalties={penalties} penaltyActions={fakePenaltyActions()} />);
  expect(screen.getByText("staff only")).toBeInTheDocument();
  expect(screen.getByText("Vitória imposta por cartão. O placar parcial foi preservado.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reabrir luta" }));
  await waitFor(() => expect(actions.reopen).toHaveBeenCalled());
  expect(confirm).toHaveBeenCalled();
  rerender(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Ana", 2: "Bia" }} clubs={{}} admin={false} actions={actions} busy={false} close={() => {}} points={{ limbs: 1, torso: 3, head: 3 }} penalties={penalties} />);
  expect(screen.queryByText("staff only")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reabrir luta" })).not.toBeInTheDocument();
});

it("saves a YouTube link when the video field is left or Enter is pressed", async () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const actions = fakeMatchActions();
  const save = actions.saveVideo;
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin actions={actions} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} />);
  expect(screen.queryByRole("button", { name: "Salvar link" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("Vídeo da luta", { selector: "summary" }));
  const video = screen.getByLabelText("Link do YouTube");
  fireEvent.change(video, { target: { value: "https://www.youtube.com/watch?v=abc123" } });
  fireEvent.blur(video);
  expect(screen.getByRole("checkbox", { name: "A divulgação do vídeo está autorizada." })).toBeChecked();
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({
    video: "https://www.youtube.com/watch?v=abc123",
    publication_authorized: true,
  })));
  save.mockClear();
  fireEvent.change(video, { target: { value: "https://www.youtube.com/watch?v=def456" } });
  fireEvent.keyDown(video, { key: "Enter" });

  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({
    video: "https://www.youtube.com/watch?v=def456",
    publication_authorized: true,
  })));
});

it("respects an unchecked video authorization while allowing link removal", async () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "https://youtu.be/old", outcome: "normal" } as Match;
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const actions = fakeMatchActions();
  const save = actions.saveVideo;
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin actions={actions} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} />);
  fireEvent.click(screen.getByText("Vídeo da luta", { selector: "summary" }));
  const video = screen.getByLabelText("Link do YouTube");
  fireEvent.click(screen.getByRole("checkbox", { name: "A divulgação do vídeo está autorizada." }));
  fireEvent.change(video, { target: { value: "https://youtu.be/new" } });
  fireEvent.blur(video);
  expect(save).not.toHaveBeenCalled();
  expect(screen.getByRole("checkbox", { name: "A divulgação do vídeo está autorizada." })).not.toBeChecked();
  fireEvent.change(video, { target: { value: "" } });
  fireEvent.blur(video);
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ video: "" })));
});

it.each(["final_ties", "tag_ties"] as const)("confirms a %s match decided past the exchange limit", phase => {
  const exchanges = [
    ...Array.from({ length: 7 }, () => ({ side: "none", kind: "none", occurred_at: null })),
    { side: "a", kind: "head", occurred_at: null },
  ];
  const match = { id: 1, a: 1, b: 2, exchanges, score_a: 3, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: true, max_exchanges_per_match: 7 } as Round;
  render(<MatchDetail m={match} round={round} phase={phase} names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin actions={fakeMatchActions()} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} />);
  expect(screen.getByRole("button", { name: "Confirmar resultado" })).toBeEnabled();
});

it("hides card controls on a draft round", () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: false } as Round;
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin actions={fakeMatchActions()} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} penaltyActions={fakePenaltyActions()} />);
  expect(screen.queryByRole("button", { name: "Desclassificar Felipe (atleta A)" })).not.toBeInTheDocument();
});

it("gives a disqualified athlete no numbered placement", () => {
  const row = (id: number, name: string, disqualified: boolean) => ({ id, name, club: "", active: true, disqualified, for: 0, against: 0, wins: 0, losses: 0, draws: 0, balance: 0, units: 0, first_bloods: 0, byes: 0, fights: 0 });
  render(<BracketRanking rows={[row(1, "Felipe", true), row(2, "Victor", false)]} title="Geral" />);
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows[0]).toHaveTextContent("1Victor");
  expect(rows[1]).toHaveTextContent("—Felipe");
});

it.each([["Preto", "black"], ["Aplicar cartão vermelho", "red"]])("asks before a %s card after automatically saving exchanges", async (label, color) => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal", started_at: "2027-03-01T10:00:00.000Z" } as Match;
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const calls: string[] = [];
  const actions = fakeMatchActions();
  const save = actions.saveResult.mockImplementation(async () => { calls.push("save"); return undefined as never; });
  const penaltyActions = fakePenaltyActions();
  penaltyActions.create.mockImplementation(async () => { calls.push("card"); });
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin actions={actions} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} penaltyActions={penaltyActions} />);
  await act(async () => { fireEvent.click(screen.getAllByRole("button", { name: /^Cabeça/ })[0]); });
  const card = screen.getByRole("button", { name: color === "black" ? "Desclassificar Felipe (atleta A)" : `${label} para Felipe (atleta A): 1 ponto` });
  fireEvent.click(card);
  expect(calls).toEqual(["save"]);
  confirm.mockReturnValue(true);
  fireEvent.click(card);
  await waitFor(() => expect(calls).toEqual(["save", "card"]));
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ confirmed: false }));
  expect(penaltyActions.create).toHaveBeenCalledWith(expect.objectContaining({ color }));
});

it("saves each exchange immediately without a provisional-save button", async () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal", started_at: "2027-03-01T10:00:00.000Z" } as Match;
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const actions = fakeMatchActions();
  const save = actions.saveResult;
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin actions={actions} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} />);
  expect(screen.queryByRole("button", { name: "Salvar placar provisório" })).not.toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Inconclusivo" })); });
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ confirmed: false, exchanges: [expect.objectContaining({ side: "none", kind: "inconclusive" })] }));
});

it("lets staff edit a black card's penalty reason without a deduction", () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal", started_at: "2027-03-01T10:00:00.000Z" } as Match;
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const penalties = [{ id: 21, competitor_id: 2, match_id: 1, phase_id: null, color: "black" as const, deduction: null }];
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin actions={fakeMatchActions()} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} penalties={penalties} penaltyActions={fakePenaltyActions()} />);
  expect(screen.getByText("Cartão preto")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Editar penalidade" }));
  const editor = screen.getByRole("dialog", { name: "Editar penalidade" });
  expect(within(editor).getByLabelText("Motivo da penalidade")).toBeInTheDocument();
  expect(within(editor).queryByRole("spinbutton")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Excluir penalidade" })).toBeInTheDocument();
});

it("asks before closing a match with an unsaved outcome selection", () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const close = vi.fn();
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin actions={fakeMatchActions()} busy={false} close={close} points={{ limbs: 1, torso: 2, head: 3 }} />);
  fireEvent.click(screen.getByRole("button", { name: "Ausência de Felipe" }));
  fireEvent.click(screen.getByRole("button", { name: /Voltar às chaves/ }));
  expect(confirm).toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: /Voltar às chaves/ }));
  expect(close).toHaveBeenCalledTimes(1);
});

it("records an absence from a dedicated button and can clear it", async () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const actions = fakeMatchActions();
  const save = actions.saveResult;
  vi.spyOn(window, "confirm").mockReturnValue(true);
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin actions={actions} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} />);
  const absence = screen.getByRole("button", { name: "Ausência de Felipe" });
  fireEvent.click(absence);
  expect(absence).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Confirmar resultado" })).toBeEnabled();
  fireEvent.click(absence);
  expect(absence).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(screen.getByRole("button", { name: "Ausência de ambos" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar resultado" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ outcome: "both_absent", confirmed: true })));
});

it("shows localized match errors instead of backend details", async () => {
  const { LanguageProvider } = await import("@/components/language-provider");
  const { BracketRequestError } = await import("@/features/brackets/api/request");
  window.localStorage.setItem("registrationLanguage", "en");
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal", started_at: "2027-03-01T10:00:00.000Z" };
  const round = { id: 1, number: 1, matches: [match], bye: null, closed: false, published: true };
  const actions = fakeMatchActions();
  actions.saveResult.mockRejectedValue(new BracketRequestError("Match not found.", 409));
  render(<LanguageProvider><MemoryRouter><MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Ana", 2: "Bob" }} clubs={{ 1: "A", 2: "B" }} admin actions={actions} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} /></MemoryRouter></LanguageProvider>);
  expect(screen.getByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Exchanges" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Inconclusive" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Match not found.");
  window.localStorage.removeItem("registrationLanguage");
});

it("renders qualification rounds and English number formatting", async () => {
  const { LanguageProvider } = await import("@/components/language-provider");
  window.localStorage.setItem("registrationLanguage", "en");
  const data = {
    revision: 1, disciplines: [],
    state: { points: { limbs: 1, torso: 3, head: 3 }, participants: [], qualification: [{ id: 1, number: 1, matches: [], bye: null, closed: true, published: true }], finals: [], qualification_ties: [], final_ties: [], qualification_round_count: 1, completed: false, published: false },
    standings: [], final_standings: [], round_standings: {},
  } as Bracket;
  vi.spyOn(bracketApi, "getOverview").mockResolvedValue({ id: 1, name: "Event", description: null, location: null, starts_at: "2026-01-01", disciplines: [{ discipline: "longsword", points: data.state.points }] });
  vi.spyOn(bracketApi, "getBracket").mockResolvedValue(data);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LanguageProvider><MemoryRouter initialEntries={["/tournaments/1?view=qualification&discipline=longsword"]}><TournamentBracket id={1} viewerKey="guest" /></MemoryRouter></LanguageProvider></QueryClientProvider>);
  expect(await screen.findByRole("button", { name: /Round 1.*0 of 0 matches completed/ })).toBeInTheDocument();
  window.localStorage.removeItem("registrationLanguage");
});
