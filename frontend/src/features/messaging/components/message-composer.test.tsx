import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "@/lib/i18n";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderWithQuery } from "@/testing/render-with-query";
import { MessageComposer } from "@/features/messaging/components/message-composer";
import { prepareMessageHtml } from "@/features/messaging/utils/prepare-message-html";

const mocks = vi.hoisted(() => ({ preview: vi.fn(), confirm: vi.fn(), history: vi.fn(), upload: vi.fn(), getFile: vi.fn(), removeFile: vi.fn() }));
vi.mock("@/features/messaging/api/messages", () => ({ previewMessage: mocks.preview, confirmMessage: mocks.confirm, getMessages: mocks.history, uploadMessageFile: mocks.upload, getMessageFile: mocks.getFile, deleteMessageDraftFile: mocks.removeFile }));
vi.mock("@/lib/session-scope", () => ({ captureSessionScope: () => ({ isCurrent: () => true }) }));
const recipients = [{ user_id: "1", name: "Ana", email: "ana@example.test" }, { user_id: "2", name: "Bia", email: "bia@example.test" }];
const clientRects = Object.getOwnPropertyDescriptor(Range.prototype, "getClientRects");
const boundingClientRect = Object.getOwnPropertyDescriptor(Range.prototype, "getBoundingClientRect");
beforeEach(() => {
  vi.resetAllMocks();
  mocks.history.mockResolvedValue([]);
  mocks.removeFile.mockResolvedValue(undefined);
  Object.defineProperties(Range.prototype, {
    getClientRects: { configurable: true, value: () => [] },
    getBoundingClientRect: { configurable: true, value: () => new DOMRect() },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  if (clientRects) Object.defineProperty(Range.prototype, "getClientRects", clientRects);
  else Reflect.deleteProperty(Range.prototype, "getClientRects");
  if (boundingClientRect) Object.defineProperty(Range.prototype, "getBoundingClientRect", boundingClientRect);
  else Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
});

async function typeMessage(text: string) {
  const body = await screen.findByRole("textbox", { name: "Mensagem" });
  await act(async () => {
    body.focus();
    fireEvent.paste(body, { clipboardData: { getData: (format: string) => format === "text/plain" ? text : "" } });
  });
  expect(body).toHaveTextContent(text);
  return body;
}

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
  await typeMessage("Olá");
  fireEvent.click(screen.getByRole("button", { name: "Revisar e-mail" }));
  const dialog = await screen.findByRole("dialog", { name: "Revisar e-mail" });
  expect(within(dialog).getByText(/bia@example.test/)).toBeInTheDocument();
  expect(mocks.preview).toHaveBeenCalledWith("staff", "Aviso", expect.stringContaining("Olá"), [recipients[1]], "staff@example.test", []);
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
  await typeMessage("Olá");
  fireEvent.click(screen.getByRole("button", { name: "Revisar e-mail" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar e enviar" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Tente novamente");
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar e enviar" }));
  await waitFor(() => expect(mocks.confirm).toHaveBeenCalledTimes(2));
  expect(mocks.confirm.mock.calls).toEqual([["staff", "same-token"], ["staff", "same-token"]]);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("preserves formatting while replacing only uploaded image URLs with their content IDs", () => {
  const html = '<p>Hello <strong>bold <em>both</em></strong></p><img src="blob:local" alt="Poster">';
  expect(prepareMessageHtml(html, new Map([["blob:local", "poster@example.test"]]))).toEqual(
    '<p>Hello <strong>bold <em>both</em></strong></p><img src="cid:poster@example.test" alt="Poster">',
  );
  expect(() => prepareMessageHtml('<img src="https://example.test/unrelated.png">', new Map())).toThrow("unsupported-image");
  expect(prepareMessageHtml('<img src="blob:local">', new Map([["blob:local", "poster@example.test"]]), new Map([["blob:local", "poster.png"]])))
    .toContain('alt="poster.png"');
});

it("reviews only files still in the draft and loads inline previews through the authenticated API", async () => {
  let nextUrl = 0;
  const createObjectURL = vi.fn(() => `blob:local-${++nextUrl}`);
  const revokeObjectURL = vi.fn();
  vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }));
  const image = { id: 10, kind: "inline", file_name: "poster.png", content_type: "image/png", size_bytes: 4, cid: "poster@example.test" };
  const attachment = { id: 12, kind: "attachment", file_name: "schedule.pdf", content_type: "application/pdf", size_bytes: 4, cid: null };
  mocks.upload.mockResolvedValueOnce(image).mockResolvedValueOnce({ ...image, id: 11, file_name: "discard.png", cid: "discard@example.test" })
    .mockResolvedValueOnce({ ...attachment, id: 13, file_name: "discard.pdf" }).mockResolvedValueOnce(attachment);
  mocks.getFile.mockResolvedValue(new Blob(["image"], { type: "image/png" }));
  mocks.preview.mockResolvedValue({ token: "review", sender: "staff@example.test", subject: "Aviso", html:
    '<p>Olá</p><img src="cid:poster@example.test" alt="poster.png"><img src="https://example.test/tracker" onerror="x()">',
    count: 1, recipients: [recipients[0]], files: [image, attachment] });
  renderWithQuery(<MessageComposer userId="staff" senderEmail="staff@example.test" language="pt" recipients={recipients} />);
  fireEvent.focus(screen.getByRole("combobox", { name: "Para" }));
  fireEvent.click(screen.getByRole("option", { name: /Ana/ }));
  fireEvent.change(screen.getByLabelText("Assunto"), { target: { value: "Aviso" } });
  await typeMessage("Olá");

  const imagePicker = screen.getByLabelText("Inserir imagem");
  const attachmentPicker = screen.getByLabelText("Anexar arquivo");
  fireEvent.change(imagePicker, { target: { files: [new File(["png"], "poster.png", { type: "image/png" })] } });
  await screen.findByRole("button", { name: "Remover imagem poster.png" });
  fireEvent.change(imagePicker, { target: { files: [new File(["png"], "discard.png", { type: "image/png" })] } });
  fireEvent.click(await screen.findByRole("button", { name: "Remover imagem discard.png" }));
  fireEvent.change(attachmentPicker, { target: { files: [new File(["pdf"], "discard.pdf", { type: "application/pdf" })] } });
  fireEvent.click(await screen.findByRole("button", { name: "Remover anexo discard.pdf" }));
  expect(mocks.removeFile).not.toHaveBeenCalledWith("staff", 11);
  expect(mocks.removeFile).toHaveBeenCalledWith("staff", 13);
  fireEvent.change(attachmentPicker, { target: { files: [new File(["pdf"], "schedule.pdf", { type: "application/pdf" })] } });
  await screen.findByRole("button", { name: "Remover anexo schedule.pdf" });

  fireEvent.click(screen.getByRole("button", { name: "Revisar e-mail" }));
  const dialog = await screen.findByRole("dialog");
  expect(mocks.preview).toHaveBeenCalledWith("staff", "Aviso",
    expect.stringContaining('src="cid:poster@example.test"'), [recipients[0]], "staff@example.test", [12]);
  expect(mocks.preview.mock.calls[0][2]).not.toContain("discard");
  expect(within(dialog).getByText("schedule.pdf")).toBeVisible();
  expect(await within(dialog).findByRole("img", { name: "poster.png" })).toHaveAttribute("src", "blob:local-3");
  expect(within(dialog).getAllByRole("img")).toHaveLength(1);
  expect(mocks.getFile).toHaveBeenCalledWith("staff", 10, expect.any(AbortSignal));
  mocks.confirm.mockResolvedValue({ id: 1, recipients: [] });
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar e enviar" }));
  await waitFor(() => expect(mocks.removeFile).toHaveBeenCalledWith("staff", 11));
  expect(mocks.removeFile).not.toHaveBeenCalledWith("staff", 10);
});

it("rejects unsupported files and surfaces a failed upload without adding it", async () => {
  mocks.upload.mockRejectedValue(new Error("http-413"));
  renderWithQuery(<MessageComposer userId="staff" senderEmail="staff@example.test" language="pt" recipients={recipients} />);
  const picker = screen.getByLabelText("Anexar arquivo");
  fireEvent.change(picker, { target: { files: [new File(["unsafe"], "index.html", { type: "text/html" })] } });
  expect(screen.getByRole("alert")).toHaveTextContent("Escolha um arquivo PDF, PNG ou JPEG");
  expect(mocks.upload).not.toHaveBeenCalled();
  fireEvent.change(picker, { target: { files: [new File(["pdf"], "large.pdf", { type: "application/pdf" })] } });
  expect(await screen.findByRole("alert")).toHaveTextContent("Escolha um arquivo menor");
  expect(screen.queryByRole("button", { name: "Remover anexo large.pdf" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Remover arquivo" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Remover arquivo" }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("shows attachment validation errors in English", () => {
  renderWithQuery(<MessageComposer userId="staff" senderEmail="staff@example.test" language="en" recipients={recipients} />);
  fireEvent.change(screen.getByLabelText("Attach file"), { target: { files: [new File(["unsafe"], "index.html", { type: "text/html" })] } });
  expect(screen.getByRole("alert")).toHaveTextContent("Choose a PDF, PNG or JPEG file.");
  expect(mocks.upload).not.toHaveBeenCalled();
});

it("blocks review during an upload and until a failed file is removed", async () => {
  let failUpload: (error: Error) => void = () => {};
  mocks.upload.mockReturnValue(new Promise((_resolve, reject) => { failUpload = reject; }));
  renderWithQuery(<MessageComposer userId="staff" senderEmail="staff@example.test" language="pt" recipients={recipients} />);
  fireEvent.focus(screen.getByRole("combobox", { name: "Para" }));
  fireEvent.click(screen.getByRole("option", { name: /Ana/ }));
  fireEvent.change(screen.getByLabelText("Assunto"), { target: { value: "Aviso" } });
  await typeMessage("Olá");
  fireEvent.change(screen.getByLabelText("Anexar arquivo"), { target: { files: [new File(["pdf"], "file.pdf", { type: "application/pdf" })] } });
  expect(screen.getByRole("button", { name: "Revisar e-mail" })).toBeDisabled();
  await act(async () => { failUpload(new Error("network")); });
  expect(screen.getByRole("button", { name: "Revisar e-mail" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Remover arquivo" }));
  expect(screen.getByRole("button", { name: "Revisar e-mail" })).toBeEnabled();
});

it("cancels an in-progress upload when the user removes it", async () => {
  let signal: AbortSignal | undefined;
  mocks.upload.mockImplementation((_user, _file, _kind, uploadSignal: AbortSignal) => {
    signal = uploadSignal;
    return new Promise((_resolve, reject) => uploadSignal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))));
  });
  renderWithQuery(<MessageComposer userId="staff" senderEmail="staff@example.test" language="pt" recipients={recipients} />);
  fireEvent.change(screen.getByLabelText("Anexar arquivo"), { target: { files: [new File(["pdf"], "file.pdf", { type: "application/pdf" })] } });
  fireEvent.click(screen.getByRole("button", { name: "Cancelar envio" }));
  expect(signal?.aborted).toBe(true);
  await waitFor(() => expect(screen.queryByRole("button", { name: "Cancelar envio" })).not.toBeInTheDocument());
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("uploads a pasted image through the same private file workflow", async () => {
  vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL: vi.fn(() => "blob:pasted"), revokeObjectURL: vi.fn() }));
  mocks.upload.mockResolvedValue({ id: 20, kind: "inline", file_name: "pasted.png", content_type: "image/png", size_bytes: 3, cid: "pasted@example.test" });
  renderWithQuery(<MessageComposer userId="staff" senderEmail="staff@example.test" language="pt" recipients={recipients} />);
  const editor = await screen.findByRole("textbox", { name: "Mensagem" });
  const image = new File(["png"], "pasted.png", { type: "image/png" });
  fireEvent.paste(editor, { clipboardData: { files: [image], getData: () => "" } });
  expect(await screen.findByRole("button", { name: "Remover imagem pasted.png" })).toBeVisible();
  expect(mocks.upload).toHaveBeenCalledWith("staff", image, "inline", expect.any(AbortSignal));
});

it("keeps an image usable when removal is undone before review", async () => {
  vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL: vi.fn(() => "blob:undo"), revokeObjectURL: vi.fn() }));
  const image = { id: 20, kind: "inline", file_name: "poster.png", content_type: "image/png", size_bytes: 3, cid: "poster@example.test" };
  mocks.upload.mockResolvedValue(image);
  mocks.preview.mockImplementation(async (_user, _subject, html) => {
    if (mocks.removeFile.mock.calls.some(([, id]) => id === image.id)) throw new Error("http-422");
    return { token: "review", sender: "staff@example.test", subject: "Aviso", html, count: 1, recipients: [recipients[0]], files: [image] };
  });
  mocks.getFile.mockResolvedValue(new Blob(["image"], { type: "image/png" }));
  renderWithQuery(<MessageComposer userId="staff" senderEmail="staff@example.test" language="pt" recipients={recipients} />);
  fireEvent.focus(screen.getByRole("combobox", { name: "Para" }));
  fireEvent.click(screen.getByRole("option", { name: /Ana/ }));
  fireEvent.change(screen.getByLabelText("Assunto"), { target: { value: "Aviso" } });
  await typeMessage("Olá");
  fireEvent.change(screen.getByLabelText("Inserir imagem"), { target: { files: [new File(["png"], "poster.png", { type: "image/png" })] } });
  const remove = await screen.findByRole("button", { name: "Remover imagem poster.png" });
  await new Promise(resolve => setTimeout(resolve, 600));
  fireEvent.click(remove);
  fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
  expect(await screen.findByRole("button", { name: "Remover imagem poster.png" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Revisar e-mail" }));
  expect(await screen.findByRole("dialog", { name: "Revisar e-mail" })).toBeVisible();
  expect(mocks.preview).toHaveBeenCalledWith("staff", "Aviso", expect.stringContaining('src="cid:poster@example.test"'), [recipients[0]], "staff@example.test", []);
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
  const body = await typeMessage("Olá");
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
  await typeMessage("Olá");
  fireEvent.click(screen.getByRole("button", { name: "Revisar e-mail" }));
  expect(await screen.findByRole("dialog", { name: "Revisar e-mail" })).toHaveTextContent("support@karlbruder.com");
  expect(mocks.preview).toHaveBeenCalledWith("staff", "Aviso", expect.stringContaining("Olá"), [recipients[0]], "support@karlbruder.com", []);
});
