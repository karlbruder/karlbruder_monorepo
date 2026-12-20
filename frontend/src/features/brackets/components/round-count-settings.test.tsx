import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { RoundCountSettings } from "./round-count-settings";

afterEach(cleanup);

it("saves a positive round count and can restore the calculated default", async () => {
  const act = vi.fn(async () => {});
  const view = render(<RoundCountSettings roundCount={3} configuredRoundCount={null} busy={false} act={act} />);
  const input = screen.getByRole("spinbutton", { name: "Quantidade de rodadas classificatórias" });
  expect(input).toHaveValue(3);
  fireEvent.change(input, { target: { value: "0" } });
  expect(screen.getByRole("button", { name: "Salvar quantidade" })).toBeDisabled();
  fireEvent.change(input, { target: { value: "9" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar quantidade" }));
  await waitFor(() => expect(act).toHaveBeenCalledWith({ action: "set_round_count", round_count: 9 }));
  expect(await screen.findByRole("status")).toHaveTextContent("atualizada");
  view.rerender(<RoundCountSettings roundCount={9} configuredRoundCount={9} busy={false} act={act} />);
  fireEvent.click(screen.getByRole("button", { name: "Usar padrão" }));
  await waitFor(() => expect(act).toHaveBeenCalledWith({ action: "set_round_count", round_count: null }));
});

it("keeps the entered value when saving fails", async () => {
  const act = vi.fn(async () => { throw new Error("Falha"); });
  render(<RoundCountSettings roundCount={3} configuredRoundCount={null} busy={false} act={act} />);
  const input = screen.getByRole("spinbutton", { name: "Quantidade de rodadas classificatórias" });
  fireEvent.change(input, { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar quantidade" }));
  await waitFor(() => expect(act).toHaveBeenCalled());
  expect(input).toHaveValue(7);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
