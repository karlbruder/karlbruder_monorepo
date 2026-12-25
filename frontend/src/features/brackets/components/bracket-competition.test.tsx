import { act, cleanup, fireEvent, render as renderWithTestingLibrary, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import * as competitionApi from "@/features/brackets/api/competition";
import type { Competition, Match, Round } from "@/features/brackets/api/competition";
import { BracketCompetition } from "@/features/brackets/components/bracket-competition";
import { CompetitionManage } from "@/features/brackets/components/competition-manage";
import { MatchDetail } from "@/features/brackets/components/match-detail";
import { CompetitionRanking } from "@/features/brackets/components/competition-ranking";
import { LanguageProvider } from "@/components/language-provider";

const render = (ui: ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithTestingLibrary(ui, {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}><LanguageProvider>{children}</LanguageProvider></QueryClientProvider>,
  });
};

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("explains when earlier final rounds must close and shows publication errors beside the action", async () => {
  const publish = vi.fn().mockRejectedValue(new Error("Não foi possível publicar esta rodada."));
  const data = {
    revision: 1, available_arenas: [], disciplines: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [], qualification: [{ number: 1, matches: [], bye: null, closed: true, published: true }],
      finals: [1, 2, 3].map(number => ({ number, matches: [], bye: null, closed: false, published: false })),
      qualification_ties: [], final_ties: [], qualification_round_count: 1, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Competition;
  const view = (current: Competition) => <MemoryRouter><CompetitionManage id={1} admin="staff" data={current} act={publish} busy={false} openMatch={() => {}} mutatePenalty={vi.fn(async () => {})} /></MemoryRouter>;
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

it("applies, adjusts and removes a fighter's card deductions before saving", async () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [{ side: "a", kind: "head", occurred_at: null }, { side: "a", kind: "head", occurred_at: null }, { side: "a", kind: "torso", occurred_at: null }], score_a: -1, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const save = vi.fn(async () => {});
  const mutatePenalty = vi.fn(async () => {});
  const penalties = [
    { id: 11, competitor_id: 1, match_id: 1, phase_id: null, color: "yellow" as const, deduction: 3 },
    { id: 12, competitor_id: 1, match_id: 1, phase_id: null, color: "yellow" as const, deduction: 3 },
    { id: 13, competitor_id: 1, match_id: 1, phase_id: null, color: "yellow" as const, deduction: 3 },
  ];
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={save} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} penalties={penalties} mutatePenalty={mutatePenalty} />);
  expect(screen.getByText("-1")).toBeInTheDocument();
  expect(screen.getAllByText("Cartão amarelo")).toHaveLength(3);
  fireEvent.change(screen.getByRole("spinbutton", { name: "Desconto do cartão de amarelo · Felipe (atleta A)" }), { target: { value: "-2" } });
  fireEvent.click(screen.getByRole("button", { name: "Amarelo −2 para Felipe (atleta A)" }));
  await waitFor(() => expect(mutatePenalty).toHaveBeenCalledWith({
    action: "create",
    body: expect.objectContaining({ competitor_id: 1, match_id: 1, color: "yellow", deduction: 2, reason: null, issued_at: expect.any(String) }),
  }));
  const recordedCards = screen.getByRole("heading", { name: "Registro da luta" }).closest(".bc-action-log") as HTMLElement;
  fireEvent.click(within(recordedCards).getAllByRole("button", { name: "Editar penalidade" })[0]);
  expect(within(recordedCards).queryByRole("button", { name: "Preto para Felipe (atleta A)" })).not.toBeInTheDocument();
  expect(within(recordedCards).queryByRole("button", { name: "Aviso para Felipe (atleta A)" })).not.toBeInTheDocument();
  const editDialog = screen.getByRole("dialog", { name: "Editar penalidade" });
  fireEvent.change(within(editDialog).getByRole("spinbutton", { name: "Desconto" }), { target: { value: "-1" } });
  fireEvent.change(within(editDialog).getByLabelText("Motivo da penalidade"), { target: { value: "staff note" } });
  fireEvent.click(within(editDialog).getByRole("button", { name: "Salvar penalidade" }));
  await waitFor(() => expect(mutatePenalty).toHaveBeenCalledWith({
    action: "update",
    penaltyId: 11,
    body: { competitor_id: 1, match_id: 1, phase: null, color: "yellow", deduction: 1, reason: "staff note" },
  }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar placar provisório" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ action: "save_match", confirmed: false })));
  expect(save.mock.calls.at(0)?.at(0)).not.toHaveProperty("yellow_a");
});

it("blocks generation for an unsaved invalid count and confirms early qualification completion", async () => {
  const act = vi.fn(async () => {});
  const data = {
    revision: 1, available_arenas: [], disciplines: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [0, 1, 2, 3].map(i => ({ id: i, name: `Atleta ${i}`, club: `Escola ${i}`, active: true })),
      qualification: [{ number: 1, matches: [], bye: null, closed: true, published: true }], finals: [],
      qualification_ties: [], final_ties: [], qualification_round_count: 2, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Competition;
  render(<MemoryRouter><CompetitionManage id={1} admin="staff" data={data} act={act} busy={false} openMatch={() => {}} mutatePenalty={vi.fn(async () => {})} /></MemoryRouter>);
  const input = screen.getByRole("textbox", { name: "Quantidade de rodadas classificatórias" });
  fireEvent.change(input, { target: { value: "1.5" } });
  expect(screen.getByRole("alert")).toHaveTextContent("número inteiro");
  expect(screen.getByRole("button", { name: "Gerar próxima rodada" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Descartar alteração" }));
  expect(screen.getByRole("button", { name: "Gerar próxima rodada" })).toBeEnabled();
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  const finish = screen.getByRole("button", { name: "Encerrar classificatória antecipadamente" });
  fireEvent.click(finish);
  expect(act).not.toHaveBeenCalled();
  fireEvent.click(finish);
  await waitFor(() => expect(act).toHaveBeenCalledWith({ action: "finish_qualification_early", confirm_early_finish: true }));
  expect(confirm).toHaveBeenCalledTimes(2);
});

it("sends the selected arena numbers when generating a final", async () => {
  const act = vi.fn(async () => {});
  const data = {
    revision: 1, available_arenas: [1, 2, 3].map(number => ({ number, club: "Clube", judge_name: "Juiz" })), disciplines: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [0, 1, 2, 3].map(i => ({ id: i, name: `Atleta ${i}`, club: `Escola ${i}`, active: true })),
      qualification: [{ number: 1, matches: [], bye: null, closed: true, published: true }], finals: [],
      qualification_ties: [], final_ties: [], qualification_round_count: 1, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Competition;
  render(<MemoryRouter><CompetitionManage id={1} admin="staff" data={data} act={act} busy={false} openMatch={() => {}} mutatePenalty={vi.fn(async () => {})} /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Gerar fase final" }));
  expect(screen.getByRole("checkbox", { name: "Selecionar arena 1" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Selecionar arena 2" })).not.toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Selecionar arena 3" })).not.toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "Selecionar arena 1" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Selecionar arena 3" }));
  fireEvent.click(screen.getByRole("button", { name: "Gerar lutas" }));
  await waitFor(() => expect(act).toHaveBeenCalledWith({ action: "generate_finals", arena_numbers: [3] }));
});

it("selects all configured arenas by default for a qualification round", () => {
  const data = {
    revision: 1, available_arenas: [1, 2, 3].map(number => ({ number, club: "Clube", judge_name: "Juiz" })), disciplines: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [0, 1, 2, 3].map(i => ({ id: i, name: `Atleta ${i}`, club: `Escola ${i}`, active: true })),
      qualification: [{ number: 1, matches: [], bye: null, closed: true, published: true, arenas: [{ number: 2 }] }], finals: [],
      qualification_ties: [], final_ties: [], qualification_round_count: 2, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Competition;
  render(<MemoryRouter><CompetitionManage id={1} admin="staff" data={data} act={vi.fn()} busy={false} openMatch={() => {}} mutatePenalty={vi.fn(async () => {})} /></MemoryRouter>);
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
  } as Competition;
  vi.spyOn(competitionApi, "getOverview").mockResolvedValue({ id: 1, name: "Torneio", description: null, location: null, starts_at: "2026-01-01", disciplines: [{ discipline: "longsword", points: data.state.points }] });
  let resolveRefresh!: (value: Competition) => void;
  const pendingRefresh = new Promise<Competition>(resolve => { resolveRefresh = resolve; });
  vi.spyOn(competitionApi, "getCompetition").mockResolvedValueOnce(data).mockReturnValueOnce(pendingRefresh);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/tournaments/1?view=qualification&discipline=longsword"]}><BracketCompetition id={1} viewerKey="guest" /></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText("Nenhuma luta disponível ainda.")).toBeInTheDocument();
  let refresh!: Promise<void>;
  act(() => { refresh = client.refetchQueries({ queryKey: ["competition", 1, "longsword"] }); });
  await waitFor(() => expect(competitionApi.getCompetition).toHaveBeenCalledTimes(2));
  expect(screen.getByText("Nenhuma luta disponível ainda.")).toBeInTheDocument();
  expect(screen.queryByText("Atualizando...")).not.toBeInTheDocument();
  await act(async () => { resolveRefresh({ ...data, state: { ...data.state, qualification: [{ number: 1, matches: [], bye: null, closed: false, published: true }] } }); await refresh; });
  expect(await screen.findByText("Rodada 1")).toBeInTheDocument();
  client.clear();
});

it("uses the configured match duration for regular and tie-break rounds", () => {
  const startedAt = new Date().toISOString();
  const occurredAt = new Date(Date.parse(startedAt) + 150_000).toISOString();
  const match = { id: 1, a: 1, b: 2, started_at: startedAt, exchanges: [{ side: "a", kind: "limbs", occurred_at: occurredAt }], score_a: 1, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const props = { m: match, round, names: { 1: "Ana", 2: "Bia" }, clubs: {}, admin: true, act: vi.fn(async () => {}), busy: false, close: () => {}, points: { limbs: 1, torso: 3, head: 3 }, timeLimit: 240 };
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
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const act = vi.fn(async () => {});
  const penalties = [{ id: 4, competitor_id: 1, match_id: 1, phase_id: null, color: "red" as const, deduction: 3, reason: "staff only" }];
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  const { rerender } = render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Ana", 2: "Bia" }} clubs={{}} admin act={act} busy={false} close={() => {}} points={{ limbs: 1, torso: 3, head: 3 }} penalties={penalties} mutatePenalty={vi.fn(async () => {})} />);
  expect(screen.getByText("staff only")).toBeInTheDocument();
  expect(screen.getByText("Vitória imposta por cartão. O placar parcial foi preservado.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reabrir luta" }));
  await waitFor(() => expect(act).toHaveBeenCalledWith(expect.objectContaining({ action: "reopen_match", match_id: 1 })));
  expect(confirm).toHaveBeenCalled();
  rerender(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Ana", 2: "Bia" }} clubs={{}} admin={false} act={act} busy={false} close={() => {}} points={{ limbs: 1, torso: 3, head: 3 }} penalties={penalties} />);
  expect(screen.queryByText("staff only")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reabrir luta" })).not.toBeInTheDocument();
});

it("saves a YouTube link when the video field is left or Enter is pressed", async () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const save = vi.fn(async () => {});
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={save} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} />);
  expect(screen.queryByRole("button", { name: "Salvar link" })).not.toBeInTheDocument();
  const video = screen.getByLabelText("Link do YouTube");
  fireEvent.change(video, { target: { value: "https://www.youtube.com/watch?v=abc123" } });
  fireEvent.blur(video);
  expect(save).not.toHaveBeenCalled();
  expect(await screen.findByRole("alert")).toHaveTextContent("Confirme a autorização de divulgação do vídeo.");
  fireEvent.click(screen.getByRole("checkbox", { name: "A divulgação do vídeo está autorizada." }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({
    action: "video",
    video: "https://www.youtube.com/watch?v=abc123",
    publication_authorized: true,
  })));
  save.mockClear();
  fireEvent.change(video, { target: { value: "https://www.youtube.com/watch?v=def456" } });
  fireEvent.keyDown(video, { key: "Enter" });
  // Consent for the previous link does not carry over.
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox", { name: "A divulgação do vídeo está autorizada." }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({
    action: "video",
    video: "https://www.youtube.com/watch?v=def456",
    publication_authorized: true,
  })));
});

it("requires new permission to replace an authorized link but none to remove it", async () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "https://youtu.be/old", outcome: "normal" } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const save = vi.fn(async () => {});
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={save} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} />);
  const video = screen.getByLabelText("Link do YouTube");
  fireEvent.change(video, { target: { value: "https://youtu.be/new" } });
  fireEvent.blur(video);
  expect(save).not.toHaveBeenCalled();
  expect(screen.getByRole("checkbox", { name: "A divulgação do vídeo está autorizada." })).not.toBeChecked();
  fireEvent.change(video, { target: { value: "" } });
  fireEvent.blur(video);
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ action: "video", video: "" })));
});

it.each(["final_ties", "tag_ties"] as const)("confirms a %s match decided past the exchange limit without expired time", phase => {
  const exchanges = [
    ...Array.from({ length: 7 }, () => ({ side: "none", kind: "none", occurred_at: null })),
    { side: "a", kind: "head", occurred_at: null },
  ];
  const match = { id: 1, a: 1, b: 2, exchanges, score_a: 3, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true, max_exchanges_per_match: 7 } as Round;
  render(<MatchDetail m={match} round={round} phase={phase} names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={vi.fn(async () => {})} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} />);
  expect(screen.getByRole("button", { name: "Confirmar resultado" })).toBeEnabled();
});

it("hides card controls on a draft round", () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: false } as Round;
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={vi.fn(async () => {})} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} mutatePenalty={vi.fn(async () => {})} />);
  expect(screen.queryByRole("button", { name: "Preto para Felipe (atleta A)" })).not.toBeInTheDocument();
});

it("gives a disqualified athlete no numbered placement", () => {
  const row = (id: number, name: string, disqualified: boolean) => ({ id, name, club: "", active: true, disqualified, for: 0, against: 0, wins: 0, losses: 0, draws: 0, balance: 0, units: 0, first_bloods: 0, byes: 0, fights: 0 });
  render(<CompetitionRanking rows={[row(1, "Felipe", true), row(2, "Victor", false)]} title="Geral" />);
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows[0]).toHaveTextContent("1Victor");
  expect(rows[1]).toHaveTextContent("—Felipe");
});

it.each([["Preto", "black"], ["Vermelho −1", "red"]])("asks before a %s card and saves unsaved exchanges first", async (label, color) => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal", started_at: "2027-03-01T10:00:00.000Z" } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const calls: string[] = [];
  const save = vi.fn(async () => { calls.push("save"); });
  const mutatePenalty = vi.fn(async () => { calls.push("card"); });
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={save} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} mutatePenalty={mutatePenalty} />);
  fireEvent.click(screen.getAllByRole("button", { name: /^Cabeça/ })[0]);
  const card = screen.getByRole("button", { name: `${label} para Felipe (atleta A)` });
  fireEvent.click(card);
  expect(calls).toEqual([]);
  confirm.mockReturnValue(true);
  fireEvent.click(card);
  await waitFor(() => expect(calls).toEqual(["save", "card"]));
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ action: "save_match", confirmed: false }));
  expect(mutatePenalty).toHaveBeenCalledWith(expect.objectContaining({ body: expect.objectContaining({ color }) }));
});

it("saves the provisional score with the keyboard shortcut", async () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const save = vi.fn(async () => {});
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={save} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} />);
  fireEvent.keyDown(window, { key: "s", metaKey: true });
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ action: "save_match", confirmed: false })));
  save.mockClear();
  fireEvent.keyDown(window, { key: "s", ctrlKey: true });
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ action: "save_match", confirmed: false })));
});

it("lets staff edit a black card's penalty reason without a deduction", () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal", started_at: "2027-03-01T10:00:00.000Z" } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const penalties = [{ id: 21, competitor_id: 2, match_id: 1, phase_id: null, color: "black" as const, deduction: null }];
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={vi.fn(async () => {})} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} penalties={penalties} mutatePenalty={vi.fn(async () => {})} />);
  expect(screen.getByText("Cartão preto")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Editar penalidade" }));
  const editor = screen.getByRole("dialog", { name: "Editar penalidade" });
  expect(within(editor).getByLabelText("Motivo da penalidade")).toBeInTheDocument();
  expect(within(editor).queryByRole("spinbutton")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Excluir penalidade" })).toBeInTheDocument();
});

it("asks before closing a match with unsaved scoring changes", () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const close = vi.fn();
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={vi.fn(async () => {})} busy={false} close={close} points={{ limbs: 1, torso: 2, head: 3 }} />);
  fireEvent.click(screen.getByRole("button", { name: "Inconclusivo" }));
  fireEvent.click(screen.getByRole("button", { name: /Voltar à competição/ }));
  expect(confirm).toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: /Voltar à competição/ }));
  expect(close).toHaveBeenCalledTimes(1);
});

it("records an absence from a dedicated button and can clear it", async () => {
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const save = vi.fn(async () => {});
  vi.spyOn(window, "confirm").mockReturnValue(true);
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={save} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} />);
  const absence = screen.getByRole("button", { name: "Ausência de Felipe" });
  fireEvent.click(absence);
  expect(absence).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Confirmar resultado" })).toBeEnabled();
  fireEvent.click(absence);
  expect(absence).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(screen.getByRole("button", { name: "Ausência de ambos" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar resultado" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ action: "save_match", outcome: "both_absent", confirmed: true })));
});

it("shows localized match errors instead of backend details", async () => {
  const { LanguageProvider } = await import("@/components/language-provider");
  const { CompetitionRequestError } = await import("@/features/brackets/api/competition");
  window.localStorage.setItem("registrationLanguage", "en");
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal", started_at: "2027-03-01T10:00:00.000Z" };
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true };
  const act = vi.fn().mockRejectedValue(new CompetitionRequestError("Match not found.", 409));
  render(<LanguageProvider><MemoryRouter><MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Ana", 2: "Bob" }} clubs={{ 1: "A", 2: "B" }} admin act={act} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} /></MemoryRouter></LanguageProvider>);
  expect(screen.getByRole("heading", { name: "Match details" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Exchanges" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Inconclusive" }));
  fireEvent.click(screen.getByRole("button", { name: "Edit exchange 1" }));
  expect(screen.getByLabelText("Exchange 1 time, seconds from start")).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole("button", { name: "Cancel edit" })[0]);
  expect(screen.getByRole("button", { name: "Remove exchange 1" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save provisional score" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Match not found.");
  window.localStorage.removeItem("registrationLanguage");
});

it("renders qualification rounds and English number formatting", async () => {
  const { LanguageProvider } = await import("@/components/language-provider");
  window.localStorage.setItem("registrationLanguage", "en");
  const data = {
    revision: 1, disciplines: [],
    state: { points: { limbs: 1, torso: 3, head: 3 }, participants: [], qualification: [{ number: 1, matches: [], bye: null, closed: true, published: true }], finals: [], qualification_ties: [], final_ties: [], qualification_round_count: 1, completed: false, published: false },
    standings: [], final_standings: [], round_standings: {},
  } as Competition;
  vi.spyOn(competitionApi, "getOverview").mockResolvedValue({ id: 1, name: "Event", description: null, location: null, starts_at: "2026-01-01", disciplines: [{ discipline: "longsword", points: data.state.points }] });
  vi.spyOn(competitionApi, "getCompetition").mockResolvedValue(data);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LanguageProvider><MemoryRouter initialEntries={["/tournaments/1?view=qualification&discipline=longsword"]}><BracketCompetition id={1} viewerKey="guest" /></MemoryRouter></LanguageProvider></QueryClientProvider>);
  expect(await screen.findByRole("button", { name: /Round 1.*0 of 0 matches completed/ })).toBeInTheDocument();
  window.localStorage.removeItem("registrationLanguage");
});
