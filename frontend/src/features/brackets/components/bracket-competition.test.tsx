import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import * as competitionApi from "@/features/brackets/api/competition";
import type { Competition } from "@/features/brackets/api/competition";
import { BracketCompetition, Manage } from "@/features/brackets/components/bracket-competition";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("blocks generation for an unsaved invalid count and confirms early qualification completion", async () => {
  const act = vi.fn(async () => {});
  const data = {
    revision: 1, available_arenas: [], modalities: [],
    state: {
      points: { limbs: 1, torso: 3, head: 3 }, participants: [0, 1, 2, 3].map(i => ({ id: `${i}`, name: `Atleta ${i}`, club: `Escola ${i}`, active: true })),
      rounds: [{ number: 1, matches: [], bye: null, closed: true, published: true }], finals: [],
      qualification_ties: [], final_ties: [], round_count: 2, completed: false, published: false,
    }, standings: [], final_standings: [], round_standings: {},
  } as Competition;
  render(<MemoryRouter><Manage id={1} admin="staff" data={data} act={act} busy={false} openMatch={() => {}} /></MemoryRouter>);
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

it("keeps the public results visible during a background refresh and displays new results", async () => {
  const data = {
    revision: 1, modalities: [],
    state: { points: { limbs: 1, torso: 3, head: 3 }, participants: [], rounds: [], finals: [], qualification_ties: [], final_ties: [], round_count: 2, completed: false, published: false },
    standings: [], final_standings: [], round_standings: {},
  } as Competition;
  vi.spyOn(competitionApi, "getOverview").mockResolvedValue({ id: 1, name: "Torneio", description: null, location: null, starts_at: "2026-01-01", modalities: [{ modality: "longsword", points: data.state.points }] });
  let resolveRefresh!: (value: Competition) => void;
  const pendingRefresh = new Promise<Competition>(resolve => { resolveRefresh = resolve; });
  vi.spyOn(competitionApi, "getCompetition").mockResolvedValueOnce(data).mockReturnValueOnce(pendingRefresh);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/chaves/1?view=rounds&modality=longsword"]}><BracketCompetition id={1} viewerKey="guest" /></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText("Nenhum confronto disponibilizado ainda.")).toBeInTheDocument();
  let refresh!: Promise<void>;
  act(() => { refresh = client.refetchQueries({ queryKey: ["competition", 1, "longsword"] }); });
  await waitFor(() => expect(competitionApi.getCompetition).toHaveBeenCalledTimes(2));
  expect(screen.getByText("Nenhum confronto disponibilizado ainda.")).toBeInTheDocument();
  expect(screen.queryByText("Atualizando...")).not.toBeInTheDocument();
  await act(async () => { resolveRefresh({ ...data, state: { ...data.state, rounds: [{ number: 1, matches: [], bye: null, closed: false, published: true }] } }); await refresh; });
  expect(await screen.findByText("Rodada 1")).toBeInTheDocument();
  client.clear();
});
