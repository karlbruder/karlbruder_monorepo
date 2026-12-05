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
  renderWithQuery(<MessageComposer userId="staff" senderEmail="staff@example.test" language="pt" recipients={recipients} />);
  expect(screen.getByText(/^0 selecionado/)).toBeInTheDocument();
  expect(screen.getByLabelText("De")).toHaveValue("staff@example.test");
  fireEvent.focus(screen.getByRole("combobox", { name: "Para" }));
  expect(screen.getByRole("option", { name: /Ana/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Selecionar todos" }));
  fireEvent.click(screen.getByRole("button", { name: "Remover Ana" }));
  expect(screen.getByText(/^1 selecionado/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Assunto"), { target: { value: "Aviso" } });
  screen.getByRole("textbox", { name: "Mensagem" }).textContent = "Olá";
  fireEvent.click(screen.getByRole("button", { name: "Revisar e-mail" }));
  const dialog = await screen.findByRole("dialog", { name: "Revisar e-mail" });
  expect(within(dialog).getByText(/bia@example.test/)).toBeInTheDocument();
  expect(mocks.preview).toHaveBeenCalledWith("staff", "Aviso", [{ runs: [{ text: "Olá", bold: false, italic: false, size: "normal" }] }], [recipients[1]], "staff@example.test");
  fireEvent.click(within(dialog).getByRole("button", { name: "Voltar para editar" }));
  expect(mocks.confirm).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Remover Bia" })).toBeInTheDocument();
});

it("retries an uncertain confirmation with the same token", async () => {
  mocks.preview.mockResolvedValue({ token: "same-token", sender: "staff@example.test", subject: "Aviso", html: "<p>Olá</p>", count: 1, recipients: [recipients[0]] });
  mocks.confirm.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({ id: 1, recipients: [] });
  renderWithQuery(<MessageComposer userId="staff" senderEmail="staff@example.test" language="pt" recipients={recipients} />);
  fireEvent.focus(screen.getByRole("combobox", { name: "Para" }));
  fireEvent.click(screen.getByRole("option", { name: /Ana/ }));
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


it("searches and selects recipients with the keyboard", () => {
  renderWithQuery(<MessageComposer userId="staff" senderEmail="staff@example.test" language="pt" recipients={recipients} />);
  const input = screen.getByRole("combobox", { name: "Para" });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "bia@" } });
  expect(screen.queryByRole("option", { name: /Ana/ })).not.toBeInTheDocument();
  expect(screen.getByRole("option", { name: /Bia/ })).toBeInTheDocument();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(screen.getByRole("button", { name: "Remover Bia" })).toBeInTheDocument();
  expect(screen.getByText(/^1 selecionado/)).toBeInTheDocument();
  fireEvent.keyDown(input, { key: "Escape" });
  expect(input).toHaveAttribute("aria-expanded", "false");
});

it("retains the draft and offers another review when account emails are unavailable", async () => {
  mocks.preview.mockRejectedValueOnce(new Error("http-503"));
  renderWithQuery(<MessageComposer userId="staff" senderEmail="staff@example.test" language="pt" recipients={recipients} />);
  fireEvent.focus(screen.getByRole("combobox", { name: "Para" }));
  fireEvent.click(screen.getByRole("option", { name: /Ana/ }));
  fireEvent.change(screen.getByLabelText("Assunto"), { target: { value: "Aviso" } });
  const body = screen.getByRole("textbox", { name: "Mensagem" });
  body.textContent = "Olá";
  fireEvent.click(screen.getByRole("button", { name: "Revisar e-mail" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("temporariamente indisponíveis");
  expect(screen.getByLabelText("Assunto")).toHaveValue("Aviso");
  expect(body).toHaveTextContent("Olá");
  expect(screen.getByRole("button", { name: "Remover Ana" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Revisar e-mail" })).toBeEnabled();
});

it("defaults to the signed-in sender and includes an edited sender in review", async () => {
  mocks.preview.mockResolvedValue({ token: "token", sender: "support@karlbruder.com", subject: "Aviso", html: "<p>Olá</p>", count: 1, recipients: [recipients[0]] });
  renderWithQuery(<MessageComposer userId="staff" senderEmail="staff@example.test" language="pt" recipients={recipients} />);
  expect(screen.getByLabelText("De")).toHaveValue("staff@example.test");
  fireEvent.change(screen.getByLabelText("De"), { target: { value: "support@karlbruder.com" } });
  fireEvent.focus(screen.getByRole("combobox", { name: "Para" }));
  fireEvent.click(screen.getByRole("option", { name: /Ana/ }));
  fireEvent.change(screen.getByLabelText("Assunto"), { target: { value: "Aviso" } });
  screen.getByRole("textbox", { name: "Mensagem" }).textContent = "Olá";
  fireEvent.click(screen.getByRole("button", { name: "Revisar e-mail" }));
  expect(await screen.findByRole("dialog", { name: "Revisar e-mail" })).toHaveTextContent("support@karlbruder.com");
  expect(mocks.preview).toHaveBeenCalledWith("staff", "Aviso", expect.any(Array), [recipients[0]], "support@karlbruder.com");
});
