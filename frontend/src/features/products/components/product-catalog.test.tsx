vi.mock("@/lib/supabase-client", () => ({ supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: "staff-token", user: { id: "staff" } } }, error: null })) } } }));
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setTestLanguage } from "@/testing/set-test-language";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ProductCatalog } from "@/features/products/components/product-catalog";
import type { KnownUse, KnownUsesSource } from "@/features/products/types/known-uses";
import { renderWithQuery } from "@/testing/render-with-query";

const plena = { id: 1, name: "Inscrição Plena", description: "Participação e prêmios", is_active: true, price_id: 11, amount: "100.00", currency: "BRL" };
const iniciante = { id: 2, name: "Inscrição Iniciante", description: "Primeira competição", is_active: true, price_id: 21, amount: "80.00", currency: "BRL" };
const plus = { id: 3, name: "Inscrição Plus", description: "Pacote de boas-vindas", is_active: false, price_id: 31, amount: "200.00", currency: "BRL" };
const monomachia: KnownUse = { key: "tournament-7", kindLabel: "Torneio", name: "Monomachia 2027", href: "/staff/tournaments/7" };

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const calls = (method: string, suffix: string) => fetchMock.mock.calls.filter(([url, init]) => (init?.method ?? "GET") === method && String(url).endsWith(suffix));

beforeEach(() => { vi.stubEnv("VITE_API_BASE_URL", "/api"); vi.stubGlobal("fetch", fetchMock); fetchMock.mockReset(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

function knownUses(overrides: Partial<KnownUsesSource> = {}): KnownUsesSource {
  return { uses: new Map([[1, [monomachia]], [3, [monomachia]]]), failed: false, reload: vi.fn(async () => {}), ...overrides };
}

function renderCatalog(source = knownUses(), onChanged = vi.fn(async () => {})) {
  renderWithQuery(<MemoryRouter><ProductCatalog userId="staff" knownUses={source} onChanged={onChanged} /></MemoryRouter>);
  return { source, onChanged };
}

function card(name: string) {
  return screen.getByRole("listitem", { name });
}

it("lists active, inactive and unused products and searches name and description without accents", async () => {
  fetchMock.mockResolvedValue(json([plena, iniciante, plus]));
  renderCatalog();
  expect(await screen.findByRole("heading", { name: "Inscrição Plena" })).toBeInTheDocument();
  expect(within(card("Inscrição Plena")).getByText("Usado em: Monomachia 2027")).toBeInTheDocument();
  expect(within(card("Inscrição Iniciante")).getByText("Nenhum uso conhecido")).toBeInTheDocument();
  expect(within(card("Inscrição Plus")).getByText("Inativo")).toBeInTheDocument();
  expect(within(card("Inscrição Plus")).queryByRole("button", { name: "Editar detalhes" })).not.toBeInTheDocument();
  expect(within(card("Inscrição Plus")).queryByRole("button", { name: "Alterar preço" })).not.toBeInTheDocument();
  expect(within(card("Inscrição Plus")).getByText("Reative o produto para editar.")).toBeInTheDocument();

  const search = screen.getByRole("searchbox", { name: "Buscar produtos" });
  fireEvent.change(search, { target: { value: "PREMIOS" } });
  expect(screen.getAllByRole("listitem").map(item => item.getAttribute("aria-labelledby"))).toEqual(["product-1-name"]);
  fireEvent.change(search, { target: { value: "camiseta" } });
  expect(screen.getByText("Nenhum produto encontrado. Busque por outro nome ou descrição.")).toBeInTheDocument();
});

it("shows an empty catalog and retries a failed load", async () => {
  fetchMock.mockResolvedValueOnce(json({ detail: "down" }, 500)).mockResolvedValueOnce(json([]));
  renderCatalog();
  expect(await screen.findByText("Não foi possível carregar os produtos.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(await screen.findByText(/Nenhum produto cadastrado/)).toBeInTheDocument();
});

it("creates an unattached product once with a normalized price and keeps entries after a failure", async () => {
  let created = false;
  let fail = true;
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      if (fail) { fail = false; return json({ detail: "error" }, 500); }
      created = true;
      return json({ ...iniciante, id: 9 }, 201);
    }
    return json(created ? [plena, { ...iniciante, id: 9 }] : [plena]);
  });
  const { onChanged } = renderCatalog();
  await screen.findByRole("heading", { name: "Inscrição Plena" });
  fireEvent.click(screen.getByRole("button", { name: "Criar produto" }));
  const form = within(screen.getByRole("form", { name: "Novo produto" }));
  fireEvent.change(form.getByLabelText("Nome do produto *"), { target: { value: "  Inscrição Iniciante " } });
  fireEvent.change(form.getByLabelText("Descrição dos benefícios *"), { target: { value: "Primeira competição" } });
  fireEvent.change(form.getByLabelText("Preço inicial em BRL *"), { target: { value: "80,555" } });
  fireEvent.click(form.getByRole("button", { name: "Criar produto" }));
  expect(form.getByRole("alert")).toHaveTextContent("até duas casas decimais");
  expect(calls("POST", "/staff/products")).toHaveLength(0);

  fireEvent.change(form.getByLabelText("Preço inicial em BRL *"), { target: { value: "80,5" } });
  fireEvent.click(form.getByRole("button", { name: "Criar produto" }));
  expect(await form.findByText(/Não foi possível criar o produto/)).toBeInTheDocument();
  expect(form.getByLabelText("Nome do produto *")).toHaveValue("  Inscrição Iniciante ");

  const submit = form.getByRole("button", { name: "Criar produto" });
  fireEvent.click(submit);
  fireEvent.click(submit);
  expect(await screen.findByText("Produto criado.")).toBeInTheDocument();
  const posts = calls("POST", "/staff/products");
  expect(posts).toHaveLength(2);
  expect(JSON.parse(posts[1][1].body)).toEqual({ name: "Inscrição Iniciante", description: "Primeira competição", amount: "80.5" });
  expect(await screen.findByRole("heading", { name: "Inscrição Iniciante" })).toBeInTheDocument();
  expect(onChanged).toHaveBeenCalled();
});

it("keeps a created product visible when the refreshed list is still missing it", async () => {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => init?.method === "POST"
    ? json({ ...iniciante, id: 9 }, 201)
    : json([plena]));
  renderCatalog();
  await screen.findByRole("heading", { name: "Inscrição Plena" });
  fireEvent.click(screen.getByRole("button", { name: "Criar produto" }));
  const form = within(screen.getByRole("form", { name: "Novo produto" }));
  fireEvent.change(form.getByLabelText("Nome do produto *"), { target: { value: "Inscrição Iniciante" } });
  fireEvent.change(form.getByLabelText("Descrição dos benefícios *"), { target: { value: "Primeira competição" } });
  fireEvent.change(form.getByLabelText("Preço inicial em BRL *"), { target: { value: "80,00" } });
  fireEvent.click(form.getByRole("button", { name: "Criar produto" }));
  expect(await screen.findByText("Produto criado.")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Inscrição Iniciante" })).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox", { name: "Buscar produtos" }), { target: { value: "iniciante" } });
  expect(screen.getByRole("heading", { name: "Inscrição Iniciante" })).toBeInTheDocument();
});

it("reviews an edit with its known uses and sends nothing when cancelled", async () => {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => init?.method === "PATCH" ? json({ ...plena, name: "Plena 2027" }) : json([plena]));
  const { source, onChanged } = renderCatalog();
  await screen.findByRole("heading", { name: "Inscrição Plena" });
  const item = within(card("Inscrição Plena"));
  fireEvent.click(item.getByRole("button", { name: "Editar detalhes" }));
  fireEvent.change(item.getByLabelText("Nome do produto *"), { target: { value: " " } });
  fireEvent.click(item.getByRole("button", { name: "Revisar alteração" }));
  expect(item.getByRole("alert")).toHaveTextContent("Informe um nome");

  fireEvent.change(item.getByLabelText("Nome do produto *"), { target: { value: "Plena 2027" } });
  fireEvent.click(item.getByRole("button", { name: "Revisar alteração" }));
  expect(await item.findByRole("link", { name: "Monomachia 2027" })).toHaveAttribute("href", "/staff/tournaments/7");
  expect(source.reload).toHaveBeenCalledTimes(1);
  expect(item.getByText("Plena 2027")).toBeInTheDocument();
  fireEvent.click(item.getByRole("button", { name: "Cancelar" }));
  expect(calls("PATCH", "/staff/products/1")).toHaveLength(0);
  expect(item.getByRole("button", { name: "Editar detalhes" })).toBeInTheDocument();

  fireEvent.click(item.getByRole("button", { name: "Editar detalhes" }));
  fireEvent.change(item.getByLabelText("Nome do produto *"), { target: { value: "Plena 2027" } });
  fireEvent.click(item.getByRole("button", { name: "Revisar alteração" }));
  fireEvent.click(await item.findByRole("button", { name: "Confirmar alteração" }));
  expect(await item.findByText("Alteração salva.", {}, { timeout: 5000 })).toBeInTheDocument();
  expect(JSON.parse(calls("PATCH", "/staff/products/1")[0][1].body)).toEqual({ name: "Plena 2027", description: "Participação e prêmios" });
  expect(onChanged).toHaveBeenCalled();
});

it("reviews a new price with its known uses and sends one price record only after confirmation", async () => {
  let repriced = false;
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") { repriced = true; return json({ ...plena, price_id: 12, amount: "120.50" }, 201); }
    return json([repriced ? { ...plena, price_id: 12, amount: "120.50" } : plena]);
  });
  const { source, onChanged } = renderCatalog();
  await screen.findByRole("heading", { name: "Inscrição Plena" });
  const item = within(card("Inscrição Plena"));
  fireEvent.click(item.getByRole("button", { name: "Alterar preço" }));
  const field = item.getByLabelText("Novo preço em BRL *");
  expect(field).toHaveValue("100,00");
  expect(field).toHaveFocus();

  fireEvent.click(item.getByRole("button", { name: "Revisar alteração" }));
  expect(item.getByRole("alert")).toHaveTextContent("igual ao preço atual");
  fireEvent.change(field, { target: { value: "100.00" } });
  fireEvent.click(item.getByRole("button", { name: "Revisar alteração" }));
  expect(item.getByRole("alert")).toHaveTextContent("igual ao preço atual");
  fireEvent.change(field, { target: { value: "120,555" } });
  fireEvent.click(item.getByRole("button", { name: "Revisar alteração" }));
  expect(item.getByRole("alert")).toHaveTextContent("até duas casas decimais");
  expect(source.reload).not.toHaveBeenCalled();

  fireEvent.change(field, { target: { value: "120,5" } });
  fireEvent.click(item.getByRole("button", { name: "Revisar alteração" }));
  expect(await item.findByRole("link", { name: "Monomachia 2027" })).toHaveAttribute("href", "/staff/tournaments/7");
  expect(item.getByText("Preço atual").nextSibling).toHaveTextContent(/R\$\s100,00/);
  expect(item.getByText("Novo preço").nextSibling).toHaveTextContent(/R\$\s120,50/);
  fireEvent.click(item.getByRole("button", { name: "Cancelar" }));
  expect(calls("POST", "/staff/products/1/prices")).toHaveLength(0);

  fireEvent.click(item.getByRole("button", { name: "Alterar preço" }));
  fireEvent.change(item.getByLabelText("Novo preço em BRL *"), { target: { value: "120,5" } });
  fireEvent.click(item.getByRole("button", { name: "Revisar alteração" }));
  const confirm = await item.findByRole("button", { name: "Confirmar novo preço" });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  expect(await item.findByText("Alteração salva.")).toBeInTheDocument();
  const posts = calls("POST", "/staff/products/1/prices");
  expect(posts).toHaveLength(1);
  expect(JSON.parse(posts[0][1].body)).toEqual({ amount: "120.5" });
  expect(onChanged).toHaveBeenCalled();
  expect(await item.findByText(/R\$\s120,50/)).toBeInTheDocument();
});

it("explains a price change that conflicts with a concurrent deactivation", async () => {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => init?.method === "POST" ? json({ detail: "Product is inactive" }, 409) : json([iniciante]));
  renderCatalog();
  await screen.findByRole("heading", { name: "Inscrição Iniciante" });
  const item = within(card("Inscrição Iniciante"));
  fireEvent.click(item.getByRole("button", { name: "Alterar preço" }));
  fireEvent.change(item.getByLabelText("Novo preço em BRL *"), { target: { value: "90" } });
  fireEvent.click(item.getByRole("button", { name: "Revisar alteração" }));
  fireEvent.click(await item.findByRole("button", { name: "Confirmar novo preço" }));
  expect(await item.findByText(/O produto mudou desde que a lista foi carregada/)).toBeInTheDocument();
  expect(item.getByRole("button", { name: "Confirmar novo preço" })).toBeDisabled();
});

it("confirms deactivation and reactivation, including a product with no known uses", async () => {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => init?.method === "POST" ? json(plena) : json([iniciante, plus]));
  renderCatalog();
  await screen.findByRole("heading", { name: "Inscrição Iniciante" });
  const unused = within(card("Inscrição Iniciante"));
  fireEvent.click(unused.getByRole("button", { name: "Desativar" }));
  expect(await unused.findByText(/Nenhum uso conhecido. A alteração vale para usos futuros./)).toBeInTheDocument();
  fireEvent.click(unused.getByRole("button", { name: "Confirmar desativação" }));
  await waitFor(() => expect(calls("POST", "/staff/products/2/deactivate")).toHaveLength(1));

  const inactive = within(card("Inscrição Plus"));
  fireEvent.click(inactive.getByRole("button", { name: "Reativar" }));
  expect(await inactive.findByRole("heading", { name: "Reativar Inscrição Plus?" })).toBeInTheDocument();
  expect(inactive.getByText(/pelo preço atual de R\$\s200,00/)).toBeInTheDocument();
  fireEvent.click(inactive.getByRole("button", { name: "Confirmar reativação" }));
  await waitFor(() => expect(calls("POST", "/staff/products/3/reactivate")).toHaveLength(1));
});

it("shows the English reactivation review with the product name and current price", async () => {
  await setTestLanguage("en");
  fetchMock.mockResolvedValue(json([plus]));
  renderWithQuery(<MemoryRouter><ProductCatalog userId="staff" knownUses={knownUses()} onChanged={vi.fn(async () => {})} /></MemoryRouter>);
  await screen.findByRole("heading", { name: "Inscrição Plus" });
  const item = within(card("Inscrição Plus"));
  fireEvent.click(item.getByRole("button", { name: "Reactivate" }));
  expect(await item.findByRole("heading", { name: "Reactivate Inscrição Plus?" })).toBeInTheDocument();
  expect(item.getByText(/current price of R\$\s?200\.00/)).toBeInTheDocument();
});

it("blocks confirmation while known uses cannot be loaded", async () => {
  fetchMock.mockResolvedValue(json([plena]));
  renderCatalog(knownUses({ uses: undefined, failed: true }));
  await screen.findByRole("heading", { name: "Inscrição Plena" });
  const item = within(card("Inscrição Plena"));
  expect(item.getByText("Usos indisponíveis")).toBeInTheDocument();
  fireEvent.click(item.getByRole("button", { name: "Desativar" }));
  expect(await item.findByText(/Não foi possível carregar os usos conhecidos/)).toBeInTheDocument();
  expect(item.getByRole("button", { name: "Confirmar desativação" })).toBeDisabled();
});

it("explains a concurrent change and refreshes the product", async () => {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => init?.method === "POST" ? json({ detail: "Product is inactive" }, 409) : json([plena]));
  const { onChanged } = renderCatalog();
  await screen.findByRole("heading", { name: "Inscrição Plena" });
  const item = within(card("Inscrição Plena"));
  fireEvent.click(item.getByRole("button", { name: "Desativar" }));
  const confirm = await item.findByRole("button", { name: "Confirmar desativação" });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  expect(await item.findByText(/O produto mudou desde que a lista foi carregada/)).toBeInTheDocument();
  expect(item.getByRole("button", { name: "Confirmar desativação" })).toBeDisabled();
  fireEvent.click(item.getByRole("button", { name: "Atualizar produto" }));
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
  expect(item.getByRole("button", { name: "Desativar" })).toBeInTheDocument();
});

it("shows the price history with the current price marked", async () => {
  fetchMock.mockImplementation(async (url: string) => String(url).endsWith("/prices")
    ? json([{ id: 12, amount: "100.00", currency: "BRL", is_active: true, is_current: true, created_at: "2026-11-03T12:00:00Z" },
      { id: 11, amount: "90.00", currency: "BRL", is_active: true, is_current: false, created_at: "2026-10-20T12:00:00Z" }])
    : json([plena]));
  renderCatalog();
  await screen.findByRole("heading", { name: "Inscrição Plena" });
  fireEvent.click(within(card("Inscrição Plena")).getByRole("button", { name: "Histórico de preços" }));
  const table = await screen.findByRole("table");
  const rows = within(table).getAllByRole("row").slice(1).map(row => row.textContent);
  expect(rows[0]).toMatch(/R\$\s100,00.*Atual/);
  expect(rows[1]).toMatch(/R\$\s90,00.*Anterior/);
});
