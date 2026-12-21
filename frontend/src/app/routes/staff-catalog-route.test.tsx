vi.mock("@/lib/supabase-client", () => ({ supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: "staff-token", user: { id: "staff" } } }, error: null })) } } }));
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import AppRouter from "@/app/router";
import { LanguageProvider } from "@/components/language-provider";
import { AuthSessionContext } from "@/features/auth/hooks/use-auth-session";
import { createQueryClient } from "@/lib/query-client";

const plena = { id: 1, name: "Inscrição Plena", description: "Participação", is_active: true, price_id: 11, amount: "100.00", currency: "BRL" };
const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const tournamentProductCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/staff/tournaments/products"));

function renderRoute(role = "admin") {
  const session = { access_token: "staff-token", user: { id: "staff", app_metadata: { karlbruder_role: role }, user_metadata: {} } } as unknown as Session;
  render(
    <QueryClientProvider client={createQueryClient()}>
      <LanguageProvider>
        <AuthSessionContext value={{ session, authReady: true, authLoading: false, authError: null, sessionLapsed: false, signInWithGoogle: vi.fn(), signOut: vi.fn(), clearSessionLapsedNotice: vi.fn() }}>
          <MemoryRouter initialEntries={["/staff/tournaments"]}><AppRouter /></MemoryRouter>
        </AuthSessionContext>
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  vi.stubGlobal("fetch", fetchMock.mockReset());
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("opens products from the guild panel and shows linked tournaments as known uses refreshed at review", async () => {
  let tournaments = [{ id: 7, name: "Monomachia 2027" }];
  fetchMock.mockImplementation(async (url: string) => {
    if (String(url).endsWith("/staff/tournaments/products")) return json([{ ...plena, tournaments }]);
    if (String(url).endsWith("/staff/products")) return json([plena]);
    return json({ items: [], total: 0 });
  });
  renderRoute();
  fireEvent.click(within(screen.getByRole("navigation", { name: "Painel da Guilda" })).getByRole("link", { name: "Produtos" }));
  expect(await screen.findByRole("heading", { name: "Produtos", level: 1 })).toBeInTheDocument();
  expect(await screen.findByText("Usado em: Monomachia 2027")).toBeInTheDocument();

  tournaments = [...tournaments, { id: 8, name: "Torneio de exemplo" }];
  const before = tournamentProductCalls().length;
  fireEvent.click(screen.getByRole("button", { name: "Desativar" }));
  expect(await screen.findByRole("link", { name: "Torneio de exemplo" })).toHaveAttribute("href", "/staff/tournaments/8");
  expect(screen.getByRole("link", { name: "Monomachia 2027" })).toHaveAttribute("href", "/staff/tournaments/7");
  expect(tournamentProductCalls().length).toBeGreaterThan(before);
});

it("blocks confirmation when linked tournaments cannot be loaded", async () => {
  fetchMock.mockImplementation(async (url: string) => {
    if (String(url).endsWith("/staff/tournaments/products")) return json({ detail: "down" }, 503);
    return json([plena]);
  });
  renderRoute();
  fireEvent.click(within(screen.getByRole("navigation", { name: "Painel da Guilda" })).getByRole("link", { name: "Produtos" }));
  await screen.findByRole("heading", { name: "Inscrição Plena" });
  fireEvent.click(screen.getByRole("button", { name: "Desativar" }));
  expect(await screen.findByText(/Não foi possível carregar os usos conhecidos/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Confirmar desativação" })).toBeDisabled();
  await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false));
});

it("keeps the product screen behind the staff restriction for non-admin accounts", () => {
  fetchMock.mockResolvedValue(json([]));
  renderRoute("guild_member");
  expect(screen.getByRole("alert")).toHaveTextContent("Acesso restrito à equipe.");
  expect(screen.queryByRole("link", { name: "Produtos" })).not.toBeInTheDocument();
});
