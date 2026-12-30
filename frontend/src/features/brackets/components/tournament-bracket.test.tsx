import { act, cleanup, fireEvent, render as renderWithTestingLibrary, screen, waitFor } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import * as bracketApi from "@/features/brackets/api/bracket";
import type { Bracket } from "@/features/brackets/api/schemas";
import { TournamentBracket } from "@/features/brackets/components/tournament-bracket";
import { BracketRanking } from "@/features/brackets/components/bracket-ranking";
import { LanguageProvider } from "@/components/language-provider";
import { TournamentOverview } from "@/features/brackets/components/tournament-overview";

const render = (ui: ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithTestingLibrary(ui, {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}><LanguageProvider>{children}</LanguageProvider></QueryClientProvider>,
  });
};

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("shows released competition shortcuts with the selected discipline and staff management", () => {
  const tournament = { id: 42, name: "Monomachia", description: null, location: null, starts_at: "2020-01-01", disciplines: [] };
  render(<MemoryRouter><TournamentOverview t={tournament} viewerKey="staff" competitionOpen canManage discipline="sabre" /></MemoryRouter>);
  expect(screen.getByRole("link", { name: /Fase classificatória/ })).toHaveAttribute("href", "/tournaments/42?view=qualification&discipline=sabre");
  expect(screen.getByRole("link", { name: /Gerenciar/ })).toHaveAttribute("href", "/staff/tournaments/42/brackets?discipline=sabre");
  const actions = screen.getByRole("complementary", { name: "Chaves" });
  const registration = screen.getByRole("link", { name: /Inscrever-me/ });
  expect(registration).toHaveAttribute("href", "/tournaments/42/registration?discipline=sabre");
  expect(actions.lastElementChild).toBe(registration);
});

it("expands and collapses a long tournament description while keeping documents visible", () => {
  const description = `${"Descrição do torneio. ".repeat(25)}Fim da descrição.`;
  const tournament = { id: 42, name: "Monomachia", description, location: null, starts_at: "2030-01-01", disciplines: [] };
  render(<MemoryRouter><TournamentOverview t={tournament} viewerKey="guest" competitionOpen={false} /></MemoryRouter>);
  expect(screen.queryByText(/Fim da descrição/)).not.toBeInTheDocument();
  expect(screen.getByText("Documentos do torneio")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Mostrar mais" }));
  expect(screen.getByText(/Fim da descrição/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Mostrar menos" }));
  expect(screen.queryByText(/Fim da descrição/)).not.toBeInTheDocument();
});

it("links an active registration with its selected discipline", () => {
  const tournament = { id: 42, name: "Monomachia", description: null, location: null, starts_at: "2030-01-01", disciplines: [] };
  render(<MemoryRouter><TournamentOverview t={tournament} viewerKey="owner" account="owner" competitionOpen={false} registrationNumber="T42-123" discipline="sabre" /></MemoryRouter>);
  expect(screen.getByRole("link", { name: /Acompanhar minha inscrição/ })).toHaveAttribute("href", "/tournaments/42/registration?registration_number=T42-123&discipline=sabre");
});

it("uses a neutral registration action when the account status is unavailable", () => {
  const tournament = { id: 42, name: "Monomachia", description: null, location: null, starts_at: "2030-01-01", disciplines: [] };
  render(<MemoryRouter><TournamentOverview t={tournament} viewerKey="owner" account="owner" competitionOpen={false} registrationUnknown /></MemoryRouter>);
  expect(screen.getByRole("link", { name: "Inscrição" })).toHaveAttribute("href", "/tournaments/42/registration");
});

it("shows placeholders without competition shortcuts or results before release", () => {
  const tournament = { id: 42, name: "Monomachia", description: null, location: null, starts_at: "2030-01-01", disciplines: [] };
  render(<MemoryRouter><TournamentOverview t={tournament} viewerKey="guest" competitionOpen={false} canManage /></MemoryRouter>);
  expect(screen.queryByRole("link", { name: /Fase classificatória/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Gerenciar/ })).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: /Pódios/ })).toBeInTheDocument();
  expect(screen.getByText(/As chaves e os resultados estarão disponíveis/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Inscrever-me/ })).toHaveAttribute("href", "/tournaments/42/registration");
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

it("gives a disqualified athlete no numbered placement", () => {
  const row = (id: number, name: string, disqualified: boolean) => ({ id, name, club: "", active: true, disqualified, for: 0, against: 0, wins: 0, losses: 0, draws: 0, balance: 0, units: 0, first_bloods: 0, byes: 0, fights: 0 });
  render(<BracketRanking rows={[row(1, "Felipe", true), row(2, "Victor", false)]} title="Geral" />);
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows[0]).toHaveTextContent("1Victor");
  expect(rows[1]).toHaveTextContent("—Felipe");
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

it("restores the selected qualification round from a deep link", async () => {
  const data = {
    revision: 1, disciplines: [],
    state: { points: { limbs: 1, torso: 3, head: 3 }, participants: [], qualification: [{ id: 1, number: 2, matches: [], bye: null, closed: true, published: true }], finals: [], qualification_ties: [], final_ties: [], qualification_round_count: 2, completed: false, published: false },
    standings: [], final_standings: [], round_standings: {},
  } as Bracket;
  vi.spyOn(bracketApi, "getOverview").mockResolvedValue({ id: 1, name: "Torneio", description: null, location: null, starts_at: "2026-01-01", disciplines: [{ discipline: "longsword", points: data.state.points }] });
  vi.spyOn(bracketApi, "getBracket").mockResolvedValue(data);
  render(<MemoryRouter initialEntries={["/tournaments/1?view=qualification&discipline=longsword&round=2"]}><TournamentBracket id={1} viewerKey="guest" /></MemoryRouter>);
  expect(await screen.findByRole("heading", { name: "Rodada 2" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /voltar às rodadas/i })).toBeInTheDocument();
});
