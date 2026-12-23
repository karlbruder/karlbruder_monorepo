vi.mock("@/lib/supabase-client", () => ({ supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: "staff-token", user: { id: "staff" } } }, error: null })) } } }));
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setTestLanguage } from "@/testing/set-test-language";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderWithQuery } from "@/testing/render-with-query";
import { TournamentProducts } from "@/features/tournament/components/tournament-products";

const product = { id: 7, name: "Plena", description: "Entrada e prêmios", is_active: true, price_id: 9, amount: "100.00", currency: "BRL", tournaments: [{ id: 1, name: "Primeiro" }, { id: 2, name: "Segundo" }] };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const fetchMock = vi.fn();
beforeEach(() => { vi.stubEnv("VITE_API_BASE_URL", "/api"); fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function catalogRequest(path: string, init: RequestInit) {
  const response = await fetchMock(`/api/staff/products${path}`, {
    ...init,
    headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  if (!response.ok) throw Object.assign(new Error(`Catalog request failed: ${response.status}`), { status: response.status });
  return response.json();
}

const catalogActions = {
  editProduct: (productId: number, details: { name: string; description: string }) => catalogRequest(`/${productId}`, { method: "PATCH", body: JSON.stringify(details) }),
  addProductPrice: (productId: number, amount: string) => catalogRequest(`/${productId}/prices`, { method: "POST", body: JSON.stringify({ amount }) }),
  deactivateProduct: (productId: number) => catalogRequest(`/${productId}/deactivate`, { method: "POST" }),
};

function renderProducts() {
  return renderWithQuery(<TournamentProducts userId="staff" tournamentId="1" catalogActions={catalogActions} />);
}

it("requires review of all linked tournaments before saving, and cancel makes no mutation", async () => {
  fetchMock.mockImplementation(async (url: string) => url.includes("/products") ? json([product]) : json({}));
  renderProducts();
  fireEvent.click(await screen.findByRole("button", { name: "Editar detalhes" }));
  expect(screen.getByLabelText("Nome do produto")).toHaveFocus();
  fireEvent.change(screen.getByLabelText("Nome do produto"), { target: { value: "Nova Plena" } });
  fireEvent.click(screen.getByRole("button", { name: "Revisar alteração" }));
  const review = screen.getByRole("region", { name: "Confirmar alteração compartilhada" });
  expect(within(review).getByText(/Primeiro, Segundo/)).toBeInTheDocument();
  expect(within(review).getByRole("heading")).toHaveFocus();
  fireEvent.click(within(review).getByRole("button", { name: "Cancelar" }));
  expect(fetchMock.mock.calls.every(([, init]) => !init?.method || init.method === "GET")).toBe(true);
  expect(screen.getByLabelText("Nome do produto")).toHaveValue("Nova Plena");
  fireEvent.click(screen.getByRole("button", { name: "Revisar alteração" }));
  fireEvent.click(within(screen.getByRole("region", { name: "Confirmar alteração compartilhada" })).getByRole("button", { name: "Confirmar alteração" }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => url === "/api/staff/products/7" && init?.method === "PATCH")).toBe(true));
});

it("retains price changes after a failed save and supports retry", async () => {
  let attempts = 0;
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/prices") && init?.method === "POST") return ++attempts === 1 ? json({}, 503) : json({});
    return json([product]);
  });
  await setTestLanguage("en");
  renderProducts();
  fireEvent.click(await screen.findByRole("button", { name: "Change price" }));
  fireEvent.change(screen.getByLabelText("New price in BRL"), { target: { value: "120.50" } });
  fireEvent.click(screen.getByRole("button", { name: "Review change" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm change" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Your changes are still here");
  expect(screen.getByText(/120.50/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Confirm change" }));
  await waitFor(() => expect(attempts).toBe(2));
  expect(await screen.findByRole("status")).toHaveTextContent("Product updated");
});

it("links an existing product to an existing tournament", async () => {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url === "/api/staff/tournaments/1/products" && init?.method === "POST") return json([product]);
    if (url === "/api/staff/tournaments/1/products") return json([]);
    return json([product]);
  });
  renderProducts();
  fireEvent.click(await screen.findByRole("button", { name: "Adicionar produto" }));
  fireEvent.change(await screen.findByLabelText("Buscar produtos"), { target: { value: "Plena" } });
  fireEvent.click(await screen.findByRole("checkbox", { name: /Plena/ }));
  fireEvent.click(screen.getByRole("button", { name: "Adicionar ao torneio" }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith("/1/products") && init?.method === "POST")).toBe(true));
  const [, init] = fetchMock.mock.calls.find(([url, options]) => url.endsWith("/1/products") && options?.method === "POST")!;
  expect(JSON.parse(init.body)).toEqual({ existing_product_ids: [7], new_products: [] });
});

it("refreshes a conflicting attachment and saves the remaining selection and retained draft", async () => {
  const otherProduct = { ...product, id: 8, name: "Social" };
  const catalog = [product, otherProduct];
  const payloads: unknown[] = [];
  let attached = false;
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url === "/api/staff/tournaments/1/products" && init?.method === "POST") {
      payloads.push(JSON.parse(String(init.body)));
      if (payloads.length === 1) {
        attached = true;
        return json({ detail: "Product already offered" }, 409);
      }
      return json(catalog);
    }
    return json(url === "/api/staff/tournaments/1/products" ? (attached ? [product] : []) : catalog);
  });
  await setTestLanguage("en");
  renderProducts();
  fireEvent.click(await screen.findByRole("button", { name: "Add product" }));
  fireEvent.change(await screen.findByLabelText("Search products"), { target: { value: "Plena" } });
  fireEvent.click(await screen.findByRole("checkbox", { name: /Plena/ }));
  fireEvent.change(screen.getByLabelText("Search products"), { target: { value: "Social" } });
  fireEvent.click(screen.getByRole("checkbox", { name: /Social/ }));
  fireEvent.click(screen.getByRole("button", { name: "Add new product" }));
  fireEvent.change(screen.getByLabelText("Product name"), { target: { value: "Plus" } });
  fireEvent.change(screen.getByLabelText("Benefits description"), { target: { value: "Entry and gifts" } });
  fireEvent.change(screen.getByLabelText("Price in BRL"), { target: { value: "125.50" } });
  fireEvent.click(screen.getByRole("button", { name: "Add to tournament" }));
  fireEvent.click(await screen.findByRole("button", { name: "Refresh products" }));
  await screen.findByRole("button", { name: "Edit details" });
  expect(screen.queryByRole("checkbox", { name: /Plena/ })).not.toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: /Social/ })).toBeChecked();
  expect(screen.getByLabelText("Product name")).toHaveValue("Plus");
  expect(screen.getByLabelText("Benefits description")).toHaveValue("Entry and gifts");
  expect(screen.getByLabelText("Price in BRL")).toHaveValue("125.50");
  fireEvent.click(screen.getByRole("button", { name: "Add to tournament" }));
  expect(await screen.findByText("Products added.")).toBeInTheDocument();
  expect(payloads).toEqual([
    { existing_product_ids: [7, 8], new_products: [{ name: "Plus", description: "Entry and gifts", amount: "125.50", consumes_capacity: true }] },
    { existing_product_ids: [8], new_products: [{ name: "Plus", description: "Entry and gifts", amount: "125.50", consumes_capacity: true }] },
  ]);
});

it("confirms global deactivation and blocks duplicate submission while pending", async () => {
  let finish!: (response: Response) => void;
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/deactivate") && init?.method === "POST") return new Promise<Response>(resolve => { finish = resolve; });
    return json([product]);
  });
  renderProducts();
  fireEvent.click(await screen.findByRole("button", { name: "Desativar" }));
  const review = screen.getByRole("region", { name: "Confirmar alteração compartilhada" });
  expect(within(review).getByText(/Primeiro, Segundo/)).toBeInTheDocument();
  fireEvent.click(within(review).getByRole("button", { name: "Confirmar alteração" }));
  expect(within(review).getByRole("button", { name: "Salvando..." })).toBeDisabled();
  await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => url.endsWith("/deactivate"))).toHaveLength(1));
  finish(json({}));
  expect(await screen.findByRole("status")).toHaveTextContent("Produto atualizado.");
});

it("shows an access error after a shared product save is denied", async () => {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => init?.method === "PATCH" ? json({}, 403) : json([product]));
  renderProducts();
  fireEvent.click(await screen.findByRole("button", { name: "Editar detalhes" }));
  fireEvent.click(screen.getByRole("button", { name: "Revisar alteração" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar alteração" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Acesso negado");
  expect(within(screen.getByRole("region", { name: "Confirmar alteração compartilhada" })).getByText(/Primeiro, Segundo/)).toBeInTheDocument();
});

it("changes capacity only for the selected tournament offering before its first purchase", async () => {
  const offered = { ...product, tournaments: [{ id: 1, name: "Primeiro", offering_id: 17, consumes_capacity: true, capacity_editable: true }, { id: 2, name: "Segundo", offering_id: 18, consumes_capacity: true, capacity_editable: false }] };
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => init?.method === "PATCH" ? json({ id: 17, consumes_capacity: false }) : json([offered]));
  await setTestLanguage("en");
  renderProducts();
  fireEvent.click(await screen.findByRole("button", { name: "Change capacity setting" }));
  expect(screen.getByText(/This applies to this tournament offering/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Confirm change" }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => url === "/api/staff/tournaments/1/products/17/capacity" && JSON.parse(String(init.body)).consumes_capacity === false)).toBe(true));
});
