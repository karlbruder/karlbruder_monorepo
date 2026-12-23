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
    revision: 1, available_arenas: [], modalities: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [], qualification: [{ number: 1, matches: [], bye: null, closed: true, published: true }],
      finals: [1, 2, 3].map(number => ({ number, matches: [], bye: null, closed: false, published: false })),
      qualification_ties: [], final_ties: [], qualification_round_count: 1, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Competition;
  const view = (current: Competition) => <MemoryRouter><CompetitionManage id={1} admin="staff" data={current} act={publish} busy={false} openMatch={() => {}} /></MemoryRouter>;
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
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal", yellow_a: 0, yellow_b: 0, red_a: 0, red_b: 2 } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const save = vi.fn(async () => {});
  render(<MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Felipe", 2: "Victor" }} clubs={{}} admin act={save} busy={false} close={() => {}} points={{ limbs: 1, torso: 3, head: 3 }} />);
  const moreYellow = screen.getByRole("button", { name: "Descontar mais um ponto — cartão amarelo — Felipe (atleta A)" });
  const lessYellow = screen.getByRole("button", { name: "Descontar um ponto a menos — cartão amarelo — Felipe (atleta A)" });
  const lessRed = screen.getByRole("button", { name: "Descontar um ponto a menos — cartão vermelho — Victor (atleta B)" });
  expect(lessYellow).toBeDisabled();
  expect(screen.getByLabelText("Pontos descontados — cartão vermelho — Victor (atleta B)")).toHaveTextContent("−2");
  fireEvent.click(moreYellow);
  fireEvent.click(moreYellow);
  fireEvent.click(moreYellow);
  expect(moreYellow).toBeDisabled();
  expect(screen.getByLabelText("Pontos descontados — cartão amarelo — Felipe (atleta A)")).toHaveTextContent("−3");
  expect(screen.getByText("-3")).toBeInTheDocument();
  fireEvent.click(lessRed);
  fireEvent.click(lessRed);
  expect(lessRed).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Salvar placar provisório" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ action: "save_match", yellow_a: 3, yellow_b: 0, red_a: 0, red_b: 0, confirmed: false })));
});

it("blocks generation for an unsaved invalid count and confirms early qualification completion", async () => {
  const act = vi.fn(async () => {});
  const data = {
    revision: 1, available_arenas: [], modalities: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [0, 1, 2, 3].map(i => ({ id: i, name: `Atleta ${i}`, club: `Escola ${i}`, active: true })),
      qualification: [{ number: 1, matches: [], bye: null, closed: true, published: true }], finals: [],
      qualification_ties: [], final_ties: [], qualification_round_count: 2, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Competition;
  render(<MemoryRouter><CompetitionManage id={1} admin="staff" data={data} act={act} busy={false} openMatch={() => {}} /></MemoryRouter>);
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
    revision: 1, available_arenas: [1, 2, 3].map(number => ({ number, club: "Clube", judge_name: "Juiz" })), modalities: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [0, 1, 2, 3].map(i => ({ id: i, name: `Atleta ${i}`, club: `Escola ${i}`, active: true })),
      qualification: [{ number: 1, matches: [], bye: null, closed: true, published: true }], finals: [],
      qualification_ties: [], final_ties: [], qualification_round_count: 1, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Competition;
  render(<MemoryRouter><CompetitionManage id={1} admin="staff" data={data} act={act} busy={false} openMatch={() => {}} /></MemoryRouter>);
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
    revision: 1, available_arenas: [1, 2, 3].map(number => ({ number, club: "Clube", judge_name: "Juiz" })), modalities: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [0, 1, 2, 3].map(i => ({ id: i, name: `Atleta ${i}`, club: `Escola ${i}`, active: true })),
      qualification: [{ number: 1, matches: [], bye: null, closed: true, published: true, arenas: [{ number: 2 }] }], finals: [],
      qualification_ties: [], final_ties: [], qualification_round_count: 2, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Competition;
  render(<MemoryRouter><CompetitionManage id={1} admin="staff" data={data} act={vi.fn()} busy={false} openMatch={() => {}} /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Gerar próxima rodada" }));
  for (const number of [1, 2, 3]) expect(screen.getByRole("checkbox", { name: `Selecionar arena ${number}` })).toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "Selecionar arena 2" }));
  expect(screen.getByRole("checkbox", { name: "Selecionar arena 2" })).not.toBeChecked();
});

it("keeps the public results visible during a background refresh and displays new results", async () => {
  const data = {
    revision: 1, modalities: [],
    state: { points: { limbs: 1, torso: 3, head: 3 }, participants: [], qualification: [], finals: [], qualification_ties: [], final_ties: [], qualification_round_count: 2, completed: false, published: false },
    standings: [], final_standings: [], round_standings: {},
  } as Competition;
  vi.spyOn(competitionApi, "getOverview").mockResolvedValue({ id: 1, name: "Torneio", description: null, location: null, starts_at: "2026-01-01", modalities: [{ modality: "longsword", points: data.state.points }] });
  let resolveRefresh!: (value: Competition) => void;
  const pendingRefresh = new Promise<Competition>(resolve => { resolveRefresh = resolve; });
  vi.spyOn(competitionApi, "getCompetition").mockResolvedValueOnce(data).mockReturnValueOnce(pendingRefresh);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/tournaments/1?view=qualification&modality=longsword"]}><BracketCompetition id={1} viewerKey="guest" /></MemoryRouter></QueryClientProvider>);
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
  const match = { id: 1, a: 1, b: 2, exchanges: [{ side: "a", kind: "limbs", seconds: 150 }], score_a: 1, score_b: 0, confirmed: false, video: "", outcome: "normal", yellow_a: 0, yellow_b: 0, red_a: 0, red_b: 0 } as Match;
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true } as Round;
  const props = { m: match, round, names: { 1: "Ana", 2: "Bia" }, clubs: {}, admin: true, act: vi.fn(async () => {}), busy: false, close: () => {}, points: { limbs: 1, torso: 3, head: 3 }, timeLimit: 240 };
  const { rerender } = render(<MatchDetail {...props} phase="qualification" />);
  expect(screen.getByLabelText("Tempo do assalto 1 em segundos")).toHaveAttribute("max", "240");
  rerender(<MatchDetail {...props} phase="qualification_ties" />);
  expect(screen.getByLabelText("Tempo do assalto 1 em segundos")).toHaveAttribute("max", "240");
});

it("shows localized match errors instead of backend details", async () => {
  const { LanguageProvider } = await import("@/components/language-provider");
  const { CompetitionRequestError } = await import("@/features/brackets/api/competition");
  window.localStorage.setItem("registrationLanguage", "en");
  const match = { id: 1, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal", yellow_a: 0, yellow_b: 0, red_a: 0, red_b: 0 };
  const round = { number: 1, matches: [match], bye: null, closed: false, published: true };
  const act = vi.fn().mockRejectedValue(new CompetitionRequestError("Match not found.", 409));
  render(<LanguageProvider><MemoryRouter><MatchDetail m={match} round={round} phase="qualification" names={{ 1: "Ana", 2: "Bob" }} clubs={{ 1: "A", 2: "B" }} admin act={act} busy={false} close={() => {}} points={{ limbs: 1, torso: 2, head: 3 }} /></MemoryRouter></LanguageProvider>);
  expect(screen.getByRole("heading", { name: "Match details" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Exchanges" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Restart exchange" }));
  expect(screen.getByLabelText("Exchange 1 time in seconds")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Remove exchange 1" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save provisional score" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Match not found.");
  window.localStorage.removeItem("registrationLanguage");
});

it("renders qualification rounds and English number formatting", async () => {
  const { LanguageProvider } = await import("@/components/language-provider");
  window.localStorage.setItem("registrationLanguage", "en");
  const data = {
    revision: 1, modalities: [],
    state: { points: { limbs: 1, torso: 3, head: 3 }, participants: [], qualification: [{ number: 1, matches: [], bye: null, closed: true, published: true }], finals: [], qualification_ties: [], final_ties: [], qualification_round_count: 1, completed: false, published: false },
    standings: [], final_standings: [], round_standings: {},
  } as Competition;
  vi.spyOn(competitionApi, "getOverview").mockResolvedValue({ id: 1, name: "Event", description: null, location: null, starts_at: "2026-01-01", modalities: [{ modality: "longsword", points: data.state.points }] });
  vi.spyOn(competitionApi, "getCompetition").mockResolvedValue(data);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LanguageProvider><MemoryRouter initialEntries={["/tournaments/1?view=qualification&modality=longsword"]}><BracketCompetition id={1} viewerKey="guest" /></MemoryRouter></LanguageProvider></QueryClientProvider>);
  expect(await screen.findByRole("button", { name: /Round 1.*0 of 0 matches completed/ })).toBeInTheDocument();
  window.localStorage.removeItem("registrationLanguage");
});
