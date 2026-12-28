import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/lib/i18n";
import { RoundCountSettings } from "@/features/brackets/staff/components/round-count-settings";
import { fakeBracketActions } from "@/testing/fake-bracket-actions";

afterEach(cleanup);

it("shows the completed-round limit in English", async () => {
  await i18n.changeLanguage("en");
  try {
    render(<RoundCountSettings roundCount={3} configuredRoundCount={3} completedRounds={2} busy={false} setRoundCount={fakeBracketActions().setRoundCount} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Number of qualification rounds" }), { target: { value: "2" } });
    expect(screen.getByRole("alert")).toHaveTextContent("greater than 2");
  } finally {
    await i18n.changeLanguage("pt");
  }
});

it("saves a positive round count and can restore the calculated default", async () => {
  const { setRoundCount } = fakeBracketActions();
  const view = render(<RoundCountSettings roundCount={3} configuredRoundCount={null} busy={false} setRoundCount={setRoundCount} />);
  const input = screen.getByRole("textbox", { name: "Quantidade de rodadas classificatórias" });
  expect(input).toHaveValue("3");
  fireEvent.change(input, { target: { value: "0" } });
  expect(screen.getByRole("button", { name: "Salvar quantidade" })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent("número inteiro maior que zero");
  fireEvent.change(input, { target: { value: "1.5" } });
  expect(screen.getByRole("alert")).toHaveTextContent("número inteiro maior que zero");
  fireEvent.change(input, { target: { value: "9" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar quantidade" }));
  await waitFor(() => expect(setRoundCount).toHaveBeenCalledWith(9));
  expect(await screen.findByRole("status")).toHaveTextContent("atualizada");
  view.rerender(<RoundCountSettings roundCount={9} configuredRoundCount={9} busy={false} setRoundCount={setRoundCount} />);
  fireEvent.click(screen.getByRole("button", { name: "Usar padrão" }));
  await waitFor(() => expect(setRoundCount).toHaveBeenCalledWith(null));
});

it("keeps the entered value when saving fails", async () => {
  const { setRoundCount } = fakeBracketActions();
  setRoundCount.mockRejectedValue(new Error("Falha"));
  render(<RoundCountSettings roundCount={3} configuredRoundCount={null} busy={false} setRoundCount={setRoundCount} />);
  const input = screen.getByRole("textbox", { name: "Quantidade de rodadas classificatórias" });
  fireEvent.change(input, { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar quantidade" }));
  await waitFor(() => expect(setRoundCount).toHaveBeenCalled());
  expect(input).toHaveValue("7");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("notifies the parent of unsaved edits and validates against already generated rounds", async () => {
  const { setRoundCount } = fakeBracketActions();
  const onDraftChange = vi.fn();
  render(<RoundCountSettings roundCount={2} configuredRoundCount={null} completedRounds={1} busy={false} setRoundCount={setRoundCount} onDraftChange={onDraftChange} />);
  const input = screen.getByRole("textbox", { name: "Quantidade de rodadas classificatórias" });
  fireEvent.change(input, { target: { value: "1" } });
  expect(onDraftChange).toHaveBeenLastCalledWith(true);
  expect(screen.getByRole("alert")).toHaveTextContent("maior que 1");
  fireEvent.change(input, { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar quantidade" }));
  await waitFor(() => expect(onDraftChange).toHaveBeenLastCalledWith(false));
  expect(setRoundCount).toHaveBeenCalledWith(3);
});
