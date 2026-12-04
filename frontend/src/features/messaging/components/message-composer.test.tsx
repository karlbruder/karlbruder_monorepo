import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderWithQuery } from "@/testing/render-with-query";
import { MessageComposer } from "@/features/messaging/components/message-composer";
import { readMessageEditor } from "@/features/messaging/utils/read-message-editor";

const mocks = vi.hoisted(() => ({ preview: vi.fn(), confirm: vi.fn(), history: vi.fn() }));
vi.mock("@/features/messaging/api/messages", () => ({ previewMessage: mocks.preview, confirmMessage: mocks.confirm, getMessages: mocks.history }));
vi.mock("@/lib/session-scope", () => ({ captureSessionScope: () => ({ isCurrent: () => true }) }));
const recipients = [{ user_id: "1", name: "Ana", email: "ana@example.test" }, { user_id: "2", name: "Bia", email: "bia@example.test" }];
beforeEach(() => { vi.resetAllMocks(); mocks.history.mockResolvedValue([]); });
afterEach(cleanup);

it("starts empty, allows selecting everyone and removing a recipient before review", async () => {
  mocks.preview.mockResolvedValue({ token: "token", sender: "staff@example.test", subject: "Aviso", html: "<p>Olá</p>", count: 1, recipients: [recipients[1]] });
  renderWithQuery(<MessageComposer userId="staff" language="pt" recipients={recipients} />);
  expect(screen.getByText("0 selecionado(s)")).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: /Ana/ })).not.toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Selecionar todos" }));
  fireEvent.click(screen.getByRole("button", { name: "Remover Ana" }));
  expect(screen.getByText("1 selecionado(s)")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Assunto"), { target: { value: "Aviso" } });
  screen.getByRole("textbox", { name: "Mensagem" }).textContent = "Olá";
  fireEvent.click(screen.getByRole("button", { name: "Revisar e-mail" }));
  const dialog = await screen.findByRole("dialog", { name: "Revisar e-mail" });
  expect(within(dialog).getByText(/bia@example.test/)).toBeInTheDocument();
  expect(mocks.preview).toHaveBeenCalledWith("staff", "Aviso", [{ runs: [{ text: "Olá", bold: false, italic: false, size: "normal" }] }], [recipients[1]]);
  fireEvent.click(within(dialog).getByRole("button", { name: "Voltar para editar" }));
  expect(mocks.confirm).not.toHaveBeenCalled();
  expect(screen.getByRole("checkbox", { name: /Bia/ })).toBeChecked();
});

it("retries an uncertain confirmation with the same token", async () => {
  mocks.preview.mockResolvedValue({ token: "same-token", sender: "staff@example.test", subject: "Aviso", html: "<p>Olá</p>", count: 1, recipients: [recipients[0]] });
  mocks.confirm.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({ id: 1, recipients: [] });
  renderWithQuery(<MessageComposer userId="staff" language="pt" recipients={recipients} />);
  fireEvent.click(screen.getByRole("checkbox", { name: /Ana/ }));
  fireEvent.change(screen.getByLabelText("Assunto"), { target: { value: "Aviso" } });
  screen.getByRole("textbox", { name: "Mensagem" }).textContent = "Olá";
  fireEvent.click(screen.getByRole("button", { name: "Revisar e-mail" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar e enviar" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Tente novamente");
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar e enviar" }));
  await waitFor(() => expect(mocks.confirm).toHaveBeenCalledTimes(2));
  expect(mocks.confirm.mock.calls).toEqual([["staff", "same-token"], ["staff", "same-token"]]);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("preserves supported text formatting in the structured document", () => {
  const element = document.createElement("div");
  element.innerHTML = "Hello <b>bold <i>both</i></b><div><font size='5'>large</font></div>";
  expect(readMessageEditor(element)).toEqual([{ runs: [
    { text: "Hello ", bold: false, italic: false, size: "normal" },
    { text: "bold ", bold: true, italic: false, size: "normal" },
    { text: "both", bold: true, italic: true, size: "normal" },
  ] }, { runs: [{ text: "large", bold: false, italic: false, size: "large" }] }]);
});
