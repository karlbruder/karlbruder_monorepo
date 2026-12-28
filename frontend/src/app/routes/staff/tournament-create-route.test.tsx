vi.mock("@/lib/supabase-client", () => ({ supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: "staff-token", user: { id: "staff" } } }, error: null })) } } }));
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import TournamentCreateRoute from "@/app/routes/staff/tournament-create-route";
import { renderWithQuery } from "@/testing/render-with-query";
import { AuthSessionContext } from "@/features/auth/hooks/use-auth-session";
import { LanguageProvider } from "@/components/language-provider";
import type { Session } from "@supabase/supabase-js";

vi.mock("@/features/auth/hooks/use-auth-session", async original => ({
  ...await original<typeof import("@/features/auth/hooks/use-auth-session")>(),
  useAuthSession: () => ({
    session: admin,
    authReady: true,
    authLoading: false,
    authError: null,
    sessionLapsed: false,
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
    clearSessionLapsedNotice: vi.fn(),
  }),
}));

const admin = { access_token: "staff-token", user: { id: "staff", app_metadata: { karlbruder_role: "admin" }, user_metadata: {} } } as unknown as Session;
const product = { id: 7, name: "Plena", description: "Entrada", is_active: true, price_id: 2, amount: "100.00", currency: "BRL", tournaments: [] };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("creates a bracket tournament with registration windows and selected products", async () => {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/tournaments/products")) return json([product]);
    if (url.endsWith("/staff/tournaments") && init?.method === "POST") return json({ id: 42, name: "Copa" });
    return json({});
  });
  renderWithQuery(
    <LanguageProvider>
      <AuthSessionContext value={{ session: admin, authReady: true, authLoading: false, authError: null, sessionLapsed: false, signInWithGoogle: vi.fn(), signOut: vi.fn(), clearSessionLapsedNotice: vi.fn() }}>
        <MemoryRouter initialEntries={["/staff/tournaments/add"]}>
          <Routes>
            <Route path="/staff/tournaments/add" element={<TournamentCreateRoute />} />
            <Route path="/staff/tournaments/:id" element={<p>Torneio criado</p>} />
          </Routes>
        </MemoryRouter>
      </AuthSessionContext>
    </LanguageProvider>,
  );
  fireEvent.change(screen.getByLabelText("Nome do torneio"), { target: { value: "Copa" } });
  fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Evento de teste" } });
  fireEvent.change(screen.getByLabelText("Data de início"), { target: { value: "2027-01-17" } });
  fireEvent.change(screen.getByLabelText("Data de término"), { target: { value: "2027-01-18" } });
  fireEvent.change(screen.getByLabelText("Capacidade de participantes"), { target: { value: "16" } });
  fireEvent.change(screen.getByLabelText("Abertura das inscrições"), { target: { value: "2026-11-01" } });
  fireEvent.change(screen.getByLabelText("Encerramento das inscrições"), { target: { value: "2027-01-10" } });
  fireEvent.change(screen.getByLabelText("Local"), { target: { value: "São Paulo" } });
  fireEvent.change(screen.getByLabelText("Chave Pix"), { target: { value: "fixture@example.test" } });
  fireEvent.click(screen.getByLabelText("Espada longa"));
  fireEvent.change(screen.getByLabelText("Buscar produtos"), { target: { value: "Plena" } });
  fireEvent.click(await screen.findByRole("checkbox", { name: /Plena/ }));
  fireEvent.click(screen.getByRole("button", { name: "Criar torneio" }));
  expect(await screen.findByText("Torneio criado")).toBeInTheDocument();
  const [, init] = fetchMock.mock.calls.find(([url, options]) => url.endsWith("/staff/tournaments") && options?.method === "POST")!;
  expect(JSON.parse(init.body)).toMatchObject({
    name: "Copa",
    registration_opens_on: "2026-11-01",
    registration_closes_on: "2027-01-10",
    is_internal: false,
    is_registration_closed: false,
    existing_product_ids: [7],
    location: "São Paulo",
    pix_key: "fixture@example.test",
  });
  await waitFor(() => expect(fetchMock.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(1));
});
