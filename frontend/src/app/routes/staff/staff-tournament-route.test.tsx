vi.mock("@/features/tournament/staff/hooks/use-staff-products", () => ({ useStaffProducts: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }) }));
vi.mock("@/features/tournament/api/tournament-tags", async (original) => ({ ...await original<typeof import("@/features/tournament/api/tournament-tags")>(), getTags: async () => [], getSelection: async () => [] }));
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import AppRouter from "@/app/router";
import { AuthSessionContext } from "@/features/auth/hooks/use-auth-session";
import { LanguageProvider } from "@/components/language-provider";
import { createQueryClient } from "@/lib/query-client";

vi.mock("@/lib/supabase-client", () => ({ supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: "staff-token", user: { id: "staff" } } }, error: null })) } } }));
const admin = { access_token: "staff-token", user: { id: "staff", app_metadata: { karlbruder_role: "admin" }, user_metadata: {} } } as unknown as Session;
const event = { id: 1, name: "First event", slug: "first", starts_at: "2027-01-17T12:00:00Z", is_internal: false, is_registration_closed: false, pix_key: "fixture" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const fetchMock = vi.fn();
function tree(path: string, session: Session | null = admin, ready = true, client: QueryClient = createQueryClient()) {
  return <QueryClientProvider client={client}><LanguageProvider><AuthSessionContext value={{ session, authReady: ready, authLoading: !ready, authError: null, sessionLapsed: false, signInWithGoogle: vi.fn(), signOut: vi.fn(), clearSessionLapsedNotice: vi.fn() }}><MemoryRouter initialEntries={[path]}><AppRouter /></MemoryRouter></AuthSessionContext></LanguageProvider></QueryClientProvider>;
}
beforeEach(() => {
  window.localStorage.clear(); window.history.replaceState({}, "", "/"); vi.stubEnv("VITE_API_BASE_URL", "/api");
  fetchMock.mockReset().mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/policy-documents")) return json({});
    if (url.endsWith("/documents")) return json([]);
    if (url.endsWith("/bracket-cover")) return json({ url: null });
    if (url.endsWith("/tags")) return json([]);
    if (url.includes("/products")) return json([]);
    if (init?.method === "DELETE") return json({ detail: "Tournament with registrations cannot be deleted" }, 409);
    if (init?.method === "PATCH" || init?.method === "POST") return json(event);
    if (url.includes("?")) return json({ items: [event, { ...event, id: 2, name: "Second event" }], total: 2 });
    return json(event);
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("starts an upcoming internal tournament by changing its start date", async () => {
  let startsAt = "2099-01-17T12:00:00Z";
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/policy-documents")) return json({});
    if (url.endsWith("/documents") || url.endsWith("/tags") || url.includes("/products")) return json([]);
    if (url.endsWith("/bracket-cover")) return json({ url: null });
    if (init?.method === "PATCH") startsAt = JSON.parse(String(init.body)).starts_at;
    return json({ ...event, is_internal: true, starts_at: startsAt });
  });
  render(tree("/staff/tournaments/1"));
  fireEvent.change(await screen.findByLabelText("Nome do torneio"), { target: { value: "Unsaved name" } });
  fireEvent.click(await screen.findByRole("button", { name: "Iniciar torneio agora" }));
  await waitFor(() => expect(screen.getByLabelText("Data de início")).not.toHaveValue("2099-01-17"));
  expect(screen.queryByRole("button", { name: "Iniciar torneio agora" })).not.toBeInTheDocument();
  expect(screen.getByLabelText("Nome do torneio")).toHaveValue("Unsaved name");
  const [, init] = fetchMock.mock.calls.find(([url, options]) => url === "/api/staff/tournaments/1" && options?.method === "PATCH")!;
  expect(Object.keys(JSON.parse(String(init.body)))).toEqual(["starts_at"]);
  expect(new Date(startsAt).getTime()).toBeLessThan(Date.now() + 5000);
});

it("keeps the tournament management page open after saving settings", async () => {
  render(tree("/staff/tournaments"));
  fireEvent.click(await screen.findByRole("link", { name: "First event" }));
  fireEvent.change(await screen.findByLabelText("Nome do torneio"), { target: { value: "Updated event" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar torneio" }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(true));
  const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === "PATCH")!;
  expect(JSON.parse(init.body)).toMatchObject({ name: "Updated event" });
  await waitFor(() => expect(screen.getByRole("button", { name: "Salvar torneio" })).toBeEnabled());
  expect(screen.getByRole("heading", { name: "First event" })).toBeInTheDocument();
  expect(screen.getByLabelText("Nome do torneio")).toHaveValue("Updated event");
  expect(screen.getByRole("status")).toHaveTextContent("Alterações do torneio salvas.");
  fireEvent.change(screen.getByLabelText("Nome do torneio"), { target: { value: "Another edit" } });
  expect(screen.queryByText("Alterações do torneio salvas.")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Second event" })).not.toBeInTheDocument();
});
it("shows translated server validation errors and preserves the tournament draft", async () => {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") return json({ detail: "Capacity cannot be below confirmed participation" }, 409);
    if (url.endsWith("/policy-documents")) return json({});
    if (url.endsWith("/documents")) return json([]);
    return json(event);
  });
  render(tree("/staff/tournaments/1"));
  fireEvent.change(await screen.findByLabelText("Nome do torneio"), { target: { value: "Draft" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar torneio" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("A capacidade não pode ser menor que o número de participantes confirmados.");
  expect(screen.getByLabelText("Nome do torneio")).toHaveValue("Draft");
  fireEvent.click(screen.getByRole("button", { name: /^Minha conta/ }));
  fireEvent.click(screen.getByRole("button", { name: "English" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Capacity cannot be below confirmed participation.");
  expect(screen.queryByText("Tournament changes saved.")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
it("lists multiple tournaments and saves tournament settings independently of document uploads", async () => {
  render(tree("/staff/tournaments"));
  fireEvent.click(await screen.findByRole("link", { name: "First event" }));
  await screen.findByDisplayValue("fixture");
  fireEvent.change(screen.getByLabelText("Nome do torneio"), { target: { value: "Updated event" } });
  const refunds = screen.getByRole("checkbox", { name: "Permitir reembolsos conforme a política de cancelamento" });
  expect(refunds).not.toBeChecked();
  fireEvent.click(refunds);
  fireEvent.click(screen.getByRole("button", { name: "Salvar torneio" }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(true));
  const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === "PATCH")!;
  const payload = JSON.parse(init.body);
  expect(payload).not.toHaveProperty("competitor_capacity");
  expect(payload).toMatchObject({ name: "Updated event", pix_key: "fixture", refunds_allowed: true });
  for (const field of ["rules_text", "rules_url", "cancellation_policy_text", "cancellation_policy_url"]) {
    expect(payload).not.toHaveProperty(field);
  }
  expect(JSON.parse(init.body)).not.toHaveProperty("registration_fee_amount");
  expect(init.headers.get("Authorization")).toBe("Bearer staff-token");
  expect(await screen.findByRole("status")).toHaveTextContent("Alterações do torneio salvas.");
  expect(screen.getByRole("heading", { name: "First event" })).toBeInTheDocument();
});
async function fillAddTournament(name = "New event") {
  fireEvent.change(await screen.findByLabelText("Nome do torneio"), { target: { value: name } });
  fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Descrição do evento" } });
  fireEvent.change(screen.getByLabelText("Data de início"), { target: { value: "2027-01-17" } });
  fireEvent.change(screen.getByLabelText("Data de término"), { target: { value: "2027-01-18" } });
  fireEvent.change(screen.getByLabelText("Capacidade de participantes"), { target: { value: "8" } });
  fireEvent.click(screen.getByLabelText("Espada longa"));
}
it("opens the saved tournament for document uploads after creating it", async () => {
  render(tree("/staff/tournaments/add"));
  await fillAddTournament();
  fireEvent.click(screen.getByRole("button", { name: "Criar torneio" }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true));
  const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === "POST")!;
  const payload = JSON.parse(init.body);
  expect(payload).not.toHaveProperty("competitor_capacity");
  expect(payload.bracket_settings).not.toHaveProperty("modalities");
  expect(payload.bracket_settings.disciplines[0]).not.toHaveProperty("modality");
  expect(payload).toMatchObject({ name: "New event", bracket_settings: { disciplines: [{ discipline: "longsword", competitor_capacity: 8 }] }, is_internal: false, refunds_allowed: false });
  await waitFor(() => expect(screen.getAllByRole("button", { name: "Enviar arquivo" })).toHaveLength(3));
});
it("publishes both policies independently and keeps the current file on a failed replacement", async () => {
  let previousRules = { id: 2, document_id: 42, title: "Regulamento", original_file_name: "regras-anteriores.pdf" };
  let cancellationDocument: { id: number; document_id: number; title: string; original_file_name: string } | undefined;
  const endpoint = "/api/staff/tournaments/1/policy-documents";
  const storage = "https://storage.example.test";
  let finishRules!: (response: Response) => void;
  let attempts = 0;
  fetchMock.mockImplementation(async (url: string) => {
    if (url === "/api/tournaments/1/policy-documents") return json({ rules: previousRules, cancellation_policy: cancellationDocument });
    if (url === endpoint + "/rules/upload-url") return json({
      storage_key: "stage-rules", upload_url: storage + "/rules",
      required_headers: { "Content-Type": "application/octet-stream" },
    });
    if (url === endpoint + "/cancellation_policy/upload-url") return json({
      storage_key: "stage-cancellation", upload_url: storage + "/cancellation",
      required_headers: { "Content-Type": "application/octet-stream" },
    });
    if (url.startsWith(storage)) return new Response(null, { status: 200 });
    if (url === "/api/staff/tournaments/1/documents/42/versions") {
      attempts += 1;
      if (attempts === 1) return new Promise<Response>(resolve => { finishRules = resolve; });
      previousRules = { ...previousRules, id: 8, original_file_name: "regras-novas.pdf" };
      return json(previousRules, 201);
    }
    if (url === endpoint + "/cancellation_policy") {
      cancellationDocument = { id: 7, document_id: 43, title: "Política de cancelamento", original_file_name: "cancelamento.pdf" };
      return json(cancellationDocument, 201);
    }
    return json(event);
  });

  render(tree("/staff/tournaments/1"));
  const rules = within(await screen.findByRole("region", { name: "Regulamento" }));
  const cancellation = within(screen.getByRole("region", { name: "Política de cancelamento" }));
  fireEvent.click(rules.getByRole("button", { name: "Substituir" }));
  const newRules = new File(["%PDF"], "regras-novas.pdf", { type: "application/pdf" });
  fireEvent.change(rules.getByLabelText("Arquivo"), { target: { files: [newRules] } });
  fireEvent.click(rules.getByRole("button", { name: "Publicar documento" }));
  await waitFor(() => expect(finishRules).toBeDefined());
  expect(rules.getByRole("status")).toHaveTextContent("Publicando documento");
  expect(rules.getByRole("button", { name: /regras-anteriores.pdf/ })).toBeInTheDocument();
  expect(rules.getByRole("button", { name: "Publicar documento" })).toBeDisabled();

  fireEvent.click(cancellation.getByRole("button", { name: "Enviar arquivo" }));
  fireEvent.change(cancellation.getByLabelText("Arquivo"), { target: { files: [new File(["%PDF"], "cancelamento.pdf")] } });
  fireEvent.click(cancellation.getByRole("button", { name: "Publicar documento" }));
  expect(await cancellation.findByRole("button", { name: /cancelamento.pdf/ })).toBeInTheDocument();

  finishRules(json({ detail: "Policy file type is not allowed" }, 415));
  expect(await rules.findByRole("alert")).toHaveTextContent("Escolha um arquivo PDF, JPEG ou PNG.");
  expect(rules.getByRole("button", { name: /regras-anteriores.pdf/ })).toBeInTheDocument();
  fireEvent.click(rules.getByRole("button", { name: "Publicar documento" }));
  expect(await rules.findByRole("button", { name: /regras-novas.pdf/ })).toBeInTheDocument();
  expect(rules.getByRole("status")).toHaveTextContent("Documento publicado.");
  expect(cancellation.getByRole("button", { name: /cancelamento.pdf/ })).toBeInTheDocument();

  const [, put] = fetchMock.mock.calls.find(([url]) => url === storage + "/rules")!;
  expect(put.method).toBe("PUT");
  expect([...put.headers]).toEqual([["content-type", "application/octet-stream"]]);
  expect(put.body).toBe(newRules);
  const [, finalize] = fetchMock.mock.calls.find(([url]) => url === "/api/staff/tournaments/1/documents/42/versions")!;
  expect(finalize.headers.get("Authorization")).toBe("Bearer staff-token");
  expect(JSON.parse(finalize.body)).toEqual({ storage_key: "stage-rules", original_file_name: "regras-novas.pdf" });
});

it("adds a titled competitor’s guide without saving the tournament form", async () => {
  const listing = "/api/tournaments/1/documents";
  const endpoint = "/api/staff/tournaments/1/documents";
  const uploadUrl = "https://storage.example.test/guide";
  const guide = { id: 9, document_id: 9, title: "Guia do competidor", original_file_name: "guide.pdf", content_type: "application/pdf" };
  let documents: typeof guide[] = [];
  fetchMock.mockImplementation(async (url: string) => {
    if (url.endsWith(listing)) return json(documents);
    if (url.endsWith("/policy-documents")) return json({});
    if (url === endpoint + "/upload-url") return json({
      storage_key: "staged-guide", upload_url: uploadUrl, required_headers: { "Content-Type": "application/octet-stream" },
    });
    if (url === uploadUrl) return new Response(null, { status: 200 });
    if (url === endpoint) {
      documents = [guide];
      return json(guide, 201);
    }
    return json(event);
  });
  render(tree("/staff/tournaments/1"));
  const additional = within(await screen.findByRole("region", { name: "Documentos adicionais" }));
  expect(await additional.findByText("Nenhum documento adicionado.")).toBeInTheDocument();
  const add = additional.getByRole("button", { name: "Adicionar documento" });
  fireEvent.click(add);
  const title = additional.getByLabelText("Título do documento");
  expect(title).toHaveFocus();
  const file = new File(["%PDF"], "guide.pdf", { type: "application/pdf" });
  fireEvent.change(additional.getByLabelText("Arquivo"), { target: { files: [file] } });
  expect(additional.getByRole("button", { name: "Adicionar arquivo" })).toBeDisabled();
  fireEvent.change(title, { target: { value: " Guia do competidor " } });
  fireEvent.click(additional.getByRole("button", { name: "Adicionar arquivo" }));
  expect(await additional.findByRole("button", { name: /Guia do competidor · guide.pdf/ })).toBeInTheDocument();
  expect(add).toHaveFocus();
  expect(fetchMock).toHaveBeenCalledWith(uploadUrl, expect.objectContaining({ method: "PUT", body: file }));
  const [, publish] = fetchMock.mock.calls.find(([url]) => url === endpoint)!;
  expect(JSON.parse(publish.body)).toEqual({
    storage_key: "staged-guide", title: "Guia do competidor", original_file_name: "guide.pdf",
  });
  expect(fetchMock.mock.calls.some(([url, options]) => url === "/api/staff/tournaments/1" && options?.method === "PATCH")).toBe(false);
});

it("asks for deletion confirmation and explains when registrations prevent deletion", async () => {
  render(tree("/staff/tournaments/1"));
  fireEvent.click(await screen.findByRole("button", { name: "Excluir torneio" }));
  expect(fetchMock.mock.calls.every(([, init]) => init?.method !== "DELETE")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Confirmar exclusão" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("possui inscrições");
  expect(screen.getByDisplayValue("fixture")).toBeInTheDocument();
});
it("keeps drafts after validation errors and supports English", async () => {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => init?.method === "POST" ? json({ detail: "bad fields" }, 422) : json([]));
  render(tree("/staff/tournaments/add"));
  fireEvent.click(screen.getByRole("button", { name: /^Minha conta/ }));
  fireEvent.click(screen.getByRole("button", { name: "English" }));
  fireEvent.change(await screen.findByLabelText("Tournament name"), { target: { value: "Draft" } });
  fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Draft description" } });
  fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2027-01-17" } });
  fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2027-01-18" } });
  fireEvent.change(screen.getByLabelText("Competitor capacity"), { target: { value: "8" } });
  fireEvent.click(screen.getByLabelText("Longsword"));
  fireEvent.click(screen.getByRole("button", { name: "Create tournament" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not create the tournament");
  expect(screen.getByLabelText("Tournament name")).toHaveValue("Draft");
});
it("shows future on the staff list when the start is more than three months away", async () => {
  const startsAt = new Date();
  startsAt.setMonth(startsAt.getMonth() + 6);
  fetchMock.mockImplementation(async (url: string) => {
    if (url.includes("?")) {
      return json({
        items: [{
          ...event,
          starts_at: startsAt.toISOString(),
          ends_at: startsAt.toISOString(),
          registration_opens_on: null,
          registration_closes_on: null,
          is_registration_closed: false,
        }],
        total: 1,
      });
    }
    return json(event);
  });
  render(tree("/staff/tournaments"));
  const card = within(await screen.findByRole("link", { name: "First event" }));
  expect(card.getByText("Futuro")).toBeInTheDocument();
  expect(card.queryByText("Inscrições abertas")).not.toBeInTheDocument();
});
it("denies non-admins without requests and waits for session restoration", () => {
  const view = render(tree("/staff/tournaments", null, false));
  expect(screen.getByRole("status")).toHaveTextContent("Carregando sua sessão");
  view.rerender(tree("/staff/tournaments", { ...admin, user: { ...admin.user, app_metadata: {} } }));
  expect(screen.getByRole("alert")).toHaveTextContent("Acesso restrito");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("deletes an eligible tournament after confirmation and returns to the list", async () => {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method === "DELETE") return new Response(null, { status: 204 });
    return url.includes("?") ? json({ items: [], total: 0 }) : json(event);
  });
  const client = createQueryClient();
  render(tree("/staff/tournaments/1", admin, true, client));
  fireEvent.click(await screen.findByRole("button", { name: "Excluir torneio" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar exclusão" }));
  await screen.findByText("Nenhum torneio encontrado.");
  expect(client.getQueryCache().findAll({ queryKey: ["staff-tournament", "staff", "1"] }).every(query => query.state.isInvalidated)).toBe(true);
  expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE")).toHaveLength(1);
});

it("waits for current details when an older tournament is cached", async () => {
  const client = createQueryClient();
  client.setQueryData(["staff-tournament", "staff", "1", "old-visit"], { ...event, pix_key: "old-key" });
  let finish!: (response: Response) => void;
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH" || !url.endsWith("/staff/tournaments/1")) return json(event);
    return new Promise<Response>(resolve => { finish = resolve; });
  });
  render(tree("/staff/tournaments/1", admin, true, client));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  expect(screen.queryByLabelText("Chave Pix")).not.toBeInTheDocument();
  finish(json({ ...event, name: "Current event", pix_key: "current-key" }));
  await screen.findByDisplayValue("current-key");
  fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Edited" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar torneio" }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(true));
  const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === "PATCH")!;
  expect(JSON.parse(init.body)).toMatchObject({ name: "Current event", pix_key: "current-key", description: "Edited" });
});

it("keeps an active draft after a failed refresh but hides controls after a 404", async () => {
  const client = createQueryClient();
  render(tree("/staff/tournaments/1", admin, true, client));
  await screen.findByLabelText("Descrição");
  fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "My draft" } });
  fetchMock.mockImplementation(async () => json({ detail: "Unavailable" }, 503));
  await client.invalidateQueries({ queryKey: ["staff-tournament"] });
  await screen.findByRole("alert");
  expect(screen.getByLabelText("Descrição")).toHaveValue("My draft");
  fetchMock.mockImplementation(async () => json({ detail: "Tournament not found" }, 404));
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Salvar torneio" })).not.toBeInTheDocument());
  expect(screen.queryByRole("button", { name: "Excluir torneio" })).not.toBeInTheDocument();
});

it("preserves all untouched timestamp instants including fractional seconds", async () => {
  const dates = { starts_at: "2027-11-07T06:30:00.123Z", ends_at: "2027-11-07T07:30:00.456Z", payment_due_at: "2027-11-07T06:45:00.789Z" };
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => init?.method === "PATCH" ? json(event) : url.includes("?") ? json({ items: [], total: 0 }) : json({ ...event, ...dates }));
  render(tree("/staff/tournaments/1"));
  await screen.findByLabelText("Descrição");
  expect(screen.getByText(/fuso horário do navegador/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Edited" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar torneio" }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(true));
  const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === "PATCH")!;
  expect(JSON.parse(init.body)).toMatchObject(dates);
});

it("sends start and end dates at their day boundaries in the browser time zone", async () => {
  render(tree("/staff/tournaments/1"));
  await screen.findByLabelText("Data de início");
  fireEvent.change(screen.getByLabelText("Data de início"), { target: { value: "2028-01-17" } });
  fireEvent.change(screen.getByLabelText("Data de término"), { target: { value: "2028-01-18" } });
  fireEvent.change(screen.getByLabelText("Prazo de pagamento"), { target: { value: "2028-01-15" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar torneio" }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(true));
  const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === "PATCH")!;
  expect(JSON.parse(init.body)).toMatchObject({ starts_at: new Date("2028-01-17T00:00:00").toISOString(), ends_at: new Date("2028-01-18T23:59:59").toISOString(), payment_due_at: new Date("2028-01-15T23:59:59").toISOString() });
});

it.each([
  [422, [{ loc: ["body", "slug"], msg: "invalid", type: "value_error" }]],
  [409, "Tournament slug already exists"],
  [409, "Capacity cannot be below confirmed participation"],
  [503, "private server error"],
])("reports actionable failures for response %s and preserves the draft", async (status, detail) => {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => init?.method === "POST" ? json({ detail }, status) : json([]));
  render(tree("/staff/tournaments/add"));
  await fillAddTournament("Draft");
  fireEvent.click(screen.getByRole("button", { name: "Criar torneio" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(detail === "Tournament slug already exists" ? "Este identificador já está em uso" : "Não foi possível criar o torneio");
  expect(screen.getByLabelText("Nome do torneio")).toHaveValue("Draft");
});

it("localizes validation and server errors in English", async () => {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => init?.method === "POST" ? json({ detail: "Unrecognized server error" }, 503) : json([]));
  render(tree("/staff/tournaments/add"));
  fireEvent.click(screen.getByRole("button", { name: /^Minha conta/ }));
  fireEvent.click(screen.getByRole("button", { name: "English" }));
  fireEvent.change(await screen.findByLabelText("Tournament name"), { target: { value: "Draft" } });
  fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Draft description" } });
  fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2027-01-17" } });
  fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2027-01-18" } });
  fireEvent.change(screen.getByLabelText("Competitor capacity"), { target: { value: "8" } });
  fireEvent.click(screen.getByLabelText("Longsword"));
  fireEvent.click(screen.getByRole("button", { name: "Create tournament" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not create the tournament");
  expect(screen.getByLabelText("Tournament name")).toHaveValue("Draft");
});

it.each(["edit", "create", "delete"])("does not redirect a later draft when a pending %s finishes", async operation => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  let finish!: (response: Response) => void;
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method === ({ edit: "PATCH", create: "POST", delete: "DELETE" }[operation])) return new Promise<Response>(resolve => { finish = resolve; });
    if (url.includes("?")) return json({ items: [event], total: 1 });
    return json(event);
  });
  render(tree(operation === "create" ? "/staff/tournaments/add" : "/staff/tournaments/1"));
  if (operation === "create") {
    await fillAddTournament("First");
    fireEvent.click(screen.getByRole("button", { name: "Criar torneio" }));
  } else if (operation === "edit") {
    fireEvent.click(await screen.findByRole("button", { name: "Salvar torneio" }));
  } else {
    fireEvent.click(await screen.findByRole("button", { name: "Excluir torneio" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar exclusão" }));
  }
  await waitFor(() => expect(finish).toBeDefined());
  const sidebar = document.querySelector(".workspace-sidebar nav")!;
  fireEvent.click(within(sidebar as HTMLElement).getByRole("link", { name: operation === "create" ? "Torneios" : "Menu de administração" }));
  fireEvent.click(await screen.findByRole("link", { name: "Criar torneio" }));
  fireEvent.change(screen.getByLabelText("Nome do torneio"), { target: { value: "Second draft" } });
  await act(async () => { finish(operation === "delete" ? new Response(null, { status: 204 }) : json(event)); });
  expect(screen.getByLabelText("Nome do torneio")).toHaveValue("Second draft");
});

it("does not finalize a staff document upload after the session changes", async () => {
  const { endSessionScope } = await import("@/lib/session-scope");
  const endpoint = "/api/staff/tournaments/1/policy-documents/rules";
  const storage = "https://storage.example.test/pending";
  let finishUpload!: (response: Response) => void;
  fetchMock.mockImplementation(async (url: string) => {
    if (url === endpoint + "/upload-url") return json({ storage_key: "staged", upload_url: storage, required_headers: { "Content-Type": "application/pdf" } });
    if (url === storage) return new Promise<Response>(resolve => { finishUpload = resolve; });
    if (url.endsWith("/policy-documents")) return json({});
    if (url.endsWith("/documents")) return json([]);
    return json(event);
  });
  render(tree("/staff/tournaments/1"));
  const rules = within(await screen.findByRole("region", { name: "Regulamento" }));
  fireEvent.click(rules.getByRole("button", { name: "Enviar arquivo" }));
  fireEvent.change(rules.getByLabelText("Arquivo"), { target: { files: [new File(["%PDF"], "rules.pdf", { type: "application/pdf" })] } });
  fireEvent.click(rules.getByRole("button", { name: "Publicar documento" }));
  await waitFor(() => expect(finishUpload).toBeTypeOf("function"));
  endSessionScope();
  finishUpload(new Response(null, { status: 200 }));
  await waitFor(() => expect(rules.getByRole("button", { name: "Publicar documento" })).not.toBeDisabled());
  expect(fetchMock.mock.calls.some(([url]) => url === endpoint)).toBe(false);
});

it("edits a policy title, retries a failed save, and cancels removal", async () => {
  let rules = { id: 2, document_id: 42, title: "Original rules", original_file_name: "rules.pdf" };
  let attempts = 0;
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url === "/api/tournaments/1/policy-documents") return json({ rules });
    if (url === "/api/tournaments/1/documents") return json([]);
    if (url === "/api/staff/tournaments/1/documents/42" && init?.method === "PATCH") {
      attempts += 1;
      if (attempts === 1) return json({ detail: "unavailable" }, 503);
      rules = { ...rules, title: JSON.parse(String(init.body)).title };
      return json(rules);
    }
    return json(event);
  });
  render(tree("/staff/tournaments/1"));
  const row = within(await screen.findByRole("region", { name: "Regulamento" }));
  const edit = row.getByRole("button", { name: "Editar título" });
  fireEvent.click(edit);
  const title = row.getByLabelText("Título do documento");
  expect(title).toHaveFocus();
  fireEvent.change(title, { target: { value: " New rules " } });
  fireEvent.click(row.getByRole("button", { name: "Salvar" }));
  expect(await row.findByRole("alert")).toHaveTextContent("Tente novamente");
  expect(title).toHaveValue(" New rules ");
  fireEvent.click(row.getByRole("button", { name: "Salvar" }));
  expect(await row.findByText("New rules")).toBeInTheDocument();
  expect(edit).toHaveFocus();
  fireEvent.click(row.getByRole("button", { name: "Remover" }));
  fireEvent.click(row.getByRole("button", { name: "Cancelar" }));
  expect(row.getByRole("button", { name: "Remover" })).toHaveFocus();
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
});

it("removes a policy only after confirmation and leaves its upload action available", async () => {
  let present = true;
  const rules = { id: 2, document_id: 42, title: "Tournament rules", original_file_name: "rules.pdf" };
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url === "/api/tournaments/1/policy-documents") return json(present ? { rules } : {});
    if (url === "/api/tournaments/1/documents") return json([]);
    if (url === "/api/staff/tournaments/1/documents/42" && init?.method === "DELETE") {
      present = false;
      return new Response(null, { status: 204 });
    }
    return json(event);
  });
  render(tree("/staff/tournaments/1"));
  const row = within(await screen.findByRole("region", { name: "Regulamento" }));
  fireEvent.click(row.getByRole("button", { name: "Remover" }));
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
  fireEvent.click(row.getByRole("button", { name: "Confirmar remoção" }));
  expect(await row.findByText("Nenhum arquivo publicado.")).toBeInTheDocument();
  expect(row.getByRole("button", { name: "Enviar arquivo" })).toBeInTheDocument();
  expect(row.queryByRole("button", { name: /rules.pdf/ })).not.toBeInTheDocument();
});

it.each([
  ["unsupported_bracket_format", "Use Sistema suíço ou nenhuma fase de qualificação", "Use Swiss or no qualification"],
  ["unsupported_scoring_method", "Apenas Ponto limpo", "Only clean scoring"],
  ["unsupported_control_points", "Informe um número inteiro não negativo", "Enter a nonnegative whole number"],
])("translates the %s validation code without displaying the server message", async (code, pt, en) => {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") return json({ detail: [{ type: code, msg: "internal server identifier", loc: ["body"] }] }, 422);
    if (url.endsWith("/policy-documents")) return json({});
    if (url.endsWith("/documents")) return json([]);
    return json(event);
  });
  render(tree("/staff/tournaments/1"));
  await screen.findByLabelText("Nome do torneio");
  fireEvent.click(screen.getByRole("button", { name: "Salvar torneio" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(pt);
  fireEvent.click(screen.getByRole("button", { name: /^Minha conta/ }));
  fireEvent.click(screen.getByRole("button", { name: "English" }));
  expect(screen.getByRole("alert")).toHaveTextContent(en);
  expect(screen.queryByText("internal server identifier")).not.toBeInTheDocument();
});

it.each([
  ["ends_at must not precede starts_at", "A data de término não pode ser anterior à data de início."],
  ["registration_closes_on must not precede registration_opens_on", "O encerramento das inscrições não pode ser anterior à abertura."],
])("translates the date order rule %s returned as text", async (detail, message) => {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") return json({ detail }, 422);
    if (url.endsWith("/policy-documents")) return json({});
    if (url.endsWith("/documents")) return json([]);
    return json(event);
  });
  render(tree("/staff/tournaments/1"));
  await screen.findByLabelText("Nome do torneio");
  fireEvent.click(screen.getByRole("button", { name: "Salvar torneio" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
});

it("shows staff operations, products, tags, and administrative fields on tournament detail", async () => {
  render(tree("/staff/tournaments/1"));
  expect(await screen.findByRole("link", { name: "Lutas e resultados" })).toHaveAttribute("href", "/staff/tournaments/1/brackets");
  expect(screen.getByRole("link", { name: "Atletas" })).toHaveAttribute("href", "/staff/tournaments/1/athletes");
  expect(screen.getByRole("link", { name: "Comunicação" })).toHaveAttribute("href", "/staff/tournaments/1/messaging");
  expect(screen.getByRole("link", { name: "Lista de espera" })).toHaveAttribute("href", "/staff/tournaments/1/waitlist");
  expect(screen.getByRole("link", { name: "Menu de administração" })).toHaveAttribute("href", "/staff/tournaments");
  expect(await screen.findByLabelText("Chave Pix")).toHaveValue("fixture");
  expect(screen.getByLabelText("Abertura das inscrições")).toBeInTheDocument();
  expect(screen.getByLabelText("Encerramento das inscrições")).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Torneio interno" })).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Inscrições encerradas" })).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Permitir reembolsos conforme a política de cancelamento" })).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "Tags do torneio" })).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "Produtos de inscrição" })).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Espada longa" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Configurar chaveamento" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Salvar torneio" })).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "Política de cancelamento" })).toBeInTheDocument();
  expect(await screen.findByRole("region", { name: "Documentos adicionais" })).toBeInTheDocument();
});

it("saves an administrative change without rewriting unchanged unsupported bracket settings", async () => {
  const unsupported = {
    disciplines: [{ discipline: "longsword", points: { limbs: 1, torso: 2, head: 3 }, match_time_limit_seconds: 180 }],
    qualification_format: "single_elimination",
    finals_format: "round_robin",
  };
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") return json({ ...event, name: "Updated event", bracket_settings: unsupported });
    if (url.endsWith("/policy-documents")) return json({});
    if (url.endsWith("/documents")) return json([]);
    if (url.endsWith("/tags")) return json([]);
    return json({ ...event, bracket_settings: unsupported });
  });
  render(tree("/staff/tournaments/1"));
  fireEvent.change(await screen.findByLabelText("Nome do torneio"), { target: { value: "Updated event" } });
  expect(screen.getByRole("button", { name: "Salvar torneio" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Salvar torneio" }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(true));
  const [, init] = fetchMock.mock.calls.find(([, options]) => options?.method === "PATCH")!;
  expect(JSON.parse(init.body)).toMatchObject({ name: "Updated event", pix_key: "fixture" });
  expect(JSON.parse(init.body)).not.toHaveProperty("bracket_settings");
});

it("keeps custom, renamed, and duplicate documents manageable by identifier", async () => {
  const documents = [
    { id: 11, document_id: 11, title: "Guia customizado", original_file_name: "guia.pdf", content_type: "application/pdf" },
    { id: 12, document_id: 12, title: "cronograma", original_file_name: "cronograma-minusculo.png", content_type: "image/png" },
    { id: 13, document_id: 13, title: "Cronograma", original_file_name: "cronograma-a.png", content_type: "image/png" },
    { id: 14, document_id: 14, title: "Cronograma", original_file_name: "cronograma-b.png", content_type: "image/png" },
  ];
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/documents") && init?.method !== "PATCH") return json(documents);
    if (url.endsWith("/policy-documents")) return json({
      cancellation_policy: { id: 21, document_id: 21, title: "Política vigente", original_file_name: "cancelamento.pdf" },
    });
    if (url.endsWith("/tags")) return json([]);
    if (url === "/api/staff/tournaments/1/documents/13" && init?.method === "PATCH") {
      documents[2] = { ...documents[2], title: JSON.parse(String(init.body)).title };
      return json(documents[2]);
    }
    return json(event);
  });
  render(tree("/staff/tournaments/1"));
  expect(await screen.findByRole("button", { name: /cancelamento.pdf/ })).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "Capa do torneio" })).toBeInTheDocument();
  const additional = within(screen.getByRole("region", { name: "Documentos adicionais" }));
  expect(additional.getByRole("region", { name: "Guia customizado" })).toBeInTheDocument();
  expect(additional.getByRole("region", { name: "cronograma" })).toBeInTheDocument();
  expect(additional.getAllByRole("region", { name: "Cronograma" })).toHaveLength(2);
  const duplicate = within(additional.getAllByRole("region", { name: "Cronograma" })[0]);
  fireEvent.click(duplicate.getByRole("button", { name: "Editar título" }));
  fireEvent.change(duplicate.getByLabelText("Título do documento"), { target: { value: "Cronograma reserva" } });
  fireEvent.click(duplicate.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => url === "/api/staff/tournaments/1/documents/13" && init?.method === "PATCH")).toBe(true));
});

it("shows a public switch for policy and additional documents and toggles it on and off", async () => {
  let rules = { id: 2, document_id: 42, title: "Rules", original_file_name: "rules.pdf", is_public: false };
  const extra = { id: 5, document_id: 43, title: "Map", original_file_name: "map.pdf", content_type: "application/pdf", is_public: true };
  const bodies: unknown[] = [];
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url === "/api/tournaments/1/policy-documents") return json({ rules });
    if (url === "/api/tournaments/1/documents") return json([extra]);
    if (url === "/api/staff/tournaments/1/documents/42" && init?.method === "PATCH") {
      const body = JSON.parse(String(init.body));
      bodies.push(body);
      rules = { ...rules, ...body };
      return json(rules);
    }
    return json(event);
  });
  render(tree("/staff/tournaments/1"));
  const row = within(await screen.findByRole("region", { name: "Regulamento" }));
  const policySwitch = row.getByRole("checkbox", { name: "Visível ao público" });
  expect(policySwitch).not.toBeChecked();
  expect(within(await screen.findByRole("region", { name: "Map" })).getByRole("checkbox", { name: "Visível ao público" })).toBeChecked();
  fireEvent.click(policySwitch);
  expect(await row.findByText("Documento agora é público.")).toBeInTheDocument();
  expect(bodies).toEqual([{ is_public: true }]);
  expect(row.getByRole("checkbox", { name: "Visível ao público" })).toBeChecked();
  fireEvent.click(row.getByRole("checkbox", { name: "Visível ao público" }));
  expect(await row.findByText("Documento não é mais público.")).toBeInTheDocument();
  expect(bodies).toEqual([{ is_public: true }, { is_public: false }]);
  expect(row.getByRole("checkbox", { name: "Visível ao público" })).not.toBeChecked();
});

it("keeps the previous visibility when the change fails", async () => {
  const extra = { id: 5, document_id: 43, title: "Map", original_file_name: "map.pdf", content_type: "application/pdf", is_public: false };
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url === "/api/tournaments/1/policy-documents") return json({});
    if (url === "/api/tournaments/1/documents") return json([extra]);
    if (url === "/api/staff/tournaments/1/documents/43" && init?.method === "PATCH") return json({ detail: "unavailable" }, 503);
    return json(event);
  });
  render(tree("/staff/tournaments/1"));
  const row = within(await screen.findByRole("region", { name: "Map" }));
  fireEvent.click(row.getByRole("checkbox", { name: "Visível ao público" }));
  expect(await row.findByRole("alert")).toHaveTextContent("Não foi possível alterar a visibilidade");
  expect(row.getByRole("checkbox", { name: "Visível ao público" })).not.toBeChecked();
});

it.each(["/staff/tournaments", "/tournaments"])("filters the complete catalog and resets pagination consistently on %s (CAT-001)", async (path) => {
  const items = Array.from({ length: 21 }, (_, index) => ({
    ...event, id: index + 1, name: index === 20 ? "Torneio Águia" : `Evento ${index + 1}`,
    starts_at: "2099-01-16T12:00:00Z", ends_at: "2099-01-17T12:00:00Z",
  }));
  fetchMock.mockImplementation(async (url: string) => {
    if (url.endsWith("/bracket-cover")) return json({ url: null });
    const params = new URL(url, "https://example.test").searchParams;
    const offset = Number(params.get("offset"));
    const limit = Number(params.get("limit"));
    return json({ items: items.slice(offset, offset + limit), total: items.length });
  });
  render(tree(path));
  await screen.findByRole("link", { name: /Evento 1(?:\s|$)/ });
  expect(screen.queryByRole("link", { name: /Torneio Águia/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox", { name: "Buscar torneio" }), { target: { value: "aguia 2099" } });
  expect(await screen.findByRole("link", { name: /Torneio Águia/ })).toBeInTheDocument();
  expect(screen.getByText("1 torneio")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Próxim/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
  fireEvent.click(screen.getByRole("button", { name: /Próxim/ }));
  expect(screen.getByRole("link", { name: /Torneio Águia/ })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Situação do torneio"), { target: { value: "concluded" } });
  expect(screen.getByText("0 torneios")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Torneio Águia/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
  expect(screen.getByRole("link", { name: /Evento 1(?:\s|$)/ })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Torneio Águia/ })).not.toBeInTheDocument();
});

it("preserves the settings draft when a section is collapsed and reopened", async () => {
  render(tree("/staff/tournaments/1"));
  const name = await screen.findByLabelText("Nome do torneio");
  fireEvent.change(name, { target: { value: "Draft name" } });
  const disclosure = screen.getByText("Configurações administrativas", { selector: "summary span" }).closest("summary")!;
  fireEvent.click(disclosure);
  expect(name).not.toBeVisible();
  fireEvent.click(disclosure);
  expect(name).toBeVisible();
  expect(name).toHaveValue("Draft name");
});

it("opens a collapsed section containing an invalid required field", async () => {
  render(tree("/staff/tournaments/1"));
  const name = await screen.findByLabelText("Nome do torneio");
  fireEvent.change(name, { target: { value: "" } });
  const disclosure = screen.getByText("Configurações administrativas", { selector: "summary span" }).closest("summary")!;
  fireEvent.click(disclosure);
  fireEvent.invalid(name);
  expect(name).toBeVisible();
});

it("collapses and expands all settings without losing the draft", async () => {
  render(tree("/staff/tournaments/1"));
  const name = await screen.findByLabelText("Nome do torneio");
  fireEvent.change(name, { target: { value: "Draft name" } });
  fireEvent.click(screen.getByRole("button", { name: "Recolher todas" }));
  expect(name).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Expandir todas" }));
  expect(name).toBeVisible();
  expect(name).toHaveValue("Draft name");
});

it("explains disabled saving when invalid competition settings are collapsed", async () => {
  render(tree("/staff/tournaments/1"));
  await screen.findByLabelText("Nome do torneio");
  const discipline = screen.getByLabelText("Espada longa");
  fireEvent.click(discipline);
  fireEvent.click(discipline);
  fireEvent.click(screen.getByText("Competição e regras", { selector: "summary span" }).closest("summary")!);
  expect(screen.getByRole("button", { name: "Salvar torneio" })).toBeDisabled();
  expect(screen.getByText("Selecione pelo menos uma modalidade.")).toBeVisible();
});
