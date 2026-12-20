import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import type { Competition } from "../api/competition";
import { Manage } from "./bracket-competition";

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
