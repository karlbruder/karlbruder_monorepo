import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { renderWithQuery } from "@/testing/render-with-query";
import { getRegistrationSummary, listStaffRegistrations } from "@/features/tournament/staff/api/staff-registrations";
import { PageHeaderContext } from "@/components/page-header-context";
import { StaffAthletesRoute } from "@/app/routes/staff/staff-athletes-route";

vi.mock("@/features/auth/hooks/use-auth-session", () => ({ useAuthSession: () => ({ session: { access_token: "token", user: { id: "staff" } } }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ language: "pt", locale: "pt-BR" }) }));
vi.mock("@/features/tournament/staff/components/staff-registration-tags", () => ({ StaffRegistrationTags: () => <p>Staff tag controls</p> }));
vi.mock("@/features/tournament/components/tag-pills", () => ({ TagPills: () => null }));
const summary = { tournament_id: 42, generated_at: "2026-12-01", counts: { total: 1, confirmed: 1, cancelled: 0, occupied_seats: 1 }, disciplines: [{ id: 1, discipline: "longsword" as const, capacity: 64, occupied: 1 }], money: { currency: "BRL" as const, registration_prices: { amount: "100.00", complete: true, missing_registration_count: 0 }, discounts: { amount: "0.00", complete: true, missing_registration_count: 0 }, after_discounts: { amount: "100.00", complete: true, missing_registration_count: 0 }, received: { amount: "100.00", complete: true, missing_registration_count: 0 } }, products: [] };
vi.mock("@/features/tournament/staff/api/staff-registrations", () => ({
  getRegistrationSummary: vi.fn(async () => summary),
  listStaffRegistrations: vi.fn(async () => [{ product_name: "Plena" as string | null, registration_number: "R1", full_name: "Ana", social_name: null, registration_status: "confirmed", parental_consent_required: true, tags: [] }]),
}));
vi.mock("@/features/tournament/api/registrations", () => ({
  getOwnRegistration: async () => ({ registration_number: "R1", registration_status: "cancelled", tournament_id: 42, full_name: "Ana", product_name: "Plena", product_description: "Benefícios mantidos: almoço e camiseta", email: "ana@example.test", birth_date: "2000-01-01", identity_document_type: "passport", identity_document_number: "123", phone: "123", city: "Cidade", country: "Brasil", hema_experience_description: "2 anos", previous_tournament_count: 0, emergency_contact_name: "Contato", emergency_contact_phone: "456" }),
  updateRegistrationDetails: async () => undefined,
  RegistrationRequestError: class extends Error {},
}));
vi.mock("@/features/tournament/api/tournament-event", () => ({
  getTournament: async () => ({ id: 42, name: "Torneio Exemplo" }),
}));
afterEach(cleanup);

it("opens registration management from the athlete list with details and staff tag controls", async () => {
  renderWithQuery(<MemoryRouter initialEntries={["/staff/tournaments/42/athletes"]}><Routes><Route path="/staff/tournaments/:tournamentId/athletes" element={<StaffAthletesRoute />} /><Route path="/staff/tournaments/:tournamentId/athletes/:registrationNumber" element={<PageHeaderContext.Provider value={[{ label: "Atletas", href: "/staff/tournaments/42/athletes" }]}><StaffAthletesRoute /></PageHeaderContext.Provider>} /></Routes></MemoryRouter>);
  expect(await screen.findByText(/Termo de responsabilidade assinado pendente/)).toBeInTheDocument();
  fireEvent.click(await screen.findByRole("link", { name: "Gerenciar inscrição" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Gerenciar inscrição" })).toBeInTheDocument();
  expect(await screen.findByText("Torneio Exemplo")).toBeInTheDocument();
  expect(screen.getByText("Tipo de inscrição").nextSibling).toHaveTextContent("Plena");
  expect(screen.getByText("Editar dados do atleta").closest("details")).not.toHaveAttribute("open");
  expect(screen.getByText("Descrição").closest("details")).not.toHaveAttribute("open");
  fireEvent.click(screen.getByText("Editar dados do atleta"));
  expect(screen.getByDisplayValue("Ana")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Descrição"));
  expect(screen.getByText("Benefícios mantidos: almoço e camiseta")).toBeInTheDocument();
  expect(screen.getByText("Staff tag controls")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Voltar para Atletas" }));
  expect(await screen.findByRole("link", { name: "Gerenciar inscrição" })).toBeInTheDocument();
});

it("shows purchased offering and tournament totals even when search has no matches", async () => {
  renderWithQuery(<MemoryRouter initialEntries={["/staff/tournaments/42/athletes"]}><Routes><Route path="/staff/tournaments/:tournamentId/athletes" element={<StaffAthletesRoute />} /></Routes></MemoryRouter>);
  expect(await screen.findByRole("cell", { name: "Plena" })).toBeInTheDocument();
  expect((await screen.findByText(/Inscrições totais: 1/)).parentElement).toHaveTextContent("Confirmadas: 1");
  fireEvent.change(screen.getByLabelText("Buscar por nome, tag ou número da inscrição"), { target: { value: "nobody" } });
  expect(screen.getByText("Nenhum atleta encontrado para esta busca.")).toBeInTheDocument();
  expect(screen.getByText(/Inscrições totais: 1/).parentElement).toHaveTextContent("Confirmadas: 1");
});


it("shows an unlimited capacity and zero registrations in the summary", async () => {
  vi.mocked(getRegistrationSummary).mockResolvedValueOnce({ ...summary, counts: { total: 0, confirmed: 0, cancelled: 0, occupied_seats: 0 }, disciplines: [{ id: 1, discipline: "longsword" as const, capacity: null, occupied: 0 }] });
  renderWithQuery(<MemoryRouter initialEntries={["/staff/tournaments/42/athletes"]}><Routes><Route path="/staff/tournaments/:tournamentId/athletes" element={<StaffAthletesRoute />} /></Routes></MemoryRouter>);
  expect((await screen.findByText(/Inscrições totais: 0/)).parentElement).toHaveTextContent("Confirmadas: 0");
});


it("shows a missing historical product and retries unavailable totals", async () => {
  vi.mocked(listStaffRegistrations).mockResolvedValueOnce([{ product_name: null, registration_number: "R1", full_name: "Ana", social_name: null, registration_status: "confirmed", parental_consent_required: false, tags: [] }]);
  vi.mocked(getRegistrationSummary).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ...summary, counts: { total: 1, confirmed: 0, cancelled: 0, occupied_seats: 0 }, disciplines: [{ id: 1, discipline: "longsword" as const, capacity: 0, occupied: 0 }] });
  renderWithQuery(<MemoryRouter initialEntries={["/staff/tournaments/42/athletes"]}><Routes><Route path="/staff/tournaments/:tournamentId/athletes" element={<StaffAthletesRoute />} /></Routes></MemoryRouter>);
  expect(await screen.findByRole("cell", { name: "Indisponível" })).toBeInTheDocument();
  expect(await screen.findByRole("alert")).toHaveTextContent("Resumo indisponível");
  fireEvent.click(screen.getByRole("button", { name: "Tentar resumo novamente" }));
  expect((await screen.findByText(/Inscrições totais: 1/)).parentElement).toHaveTextContent("Confirmadas: 0");
});

it("shows product totals and marks incomplete prices without changing them on search", async () => {
  vi.mocked(getRegistrationSummary).mockResolvedValueOnce({
    ...summary,
    money: { ...summary.money, registration_prices: { amount: "50.00", complete: false, missing_registration_count: 1 } },
    products: [{
      tournament_product_id: 4, name: "Passe da Realeza", available_for_registration: true,
      consumes_capacity: false, counts: { total: 1, confirmed: 1, cancelled: 0, occupied_seats: 0 },
      money: { ...summary.money, registration_prices: { amount: "50.00", complete: false, missing_registration_count: 1 } },
    }],
  });
  renderWithQuery(<MemoryRouter initialEntries={["/staff/tournaments/42/athletes"]}><Routes><Route path="/staff/tournaments/:tournamentId/athletes" element={<StaffAthletesRoute />} /></Routes></MemoryRouter>);
  expect(await screen.findByText("Passe da Realeza*")).toBeInTheDocument();
  expect(screen.getByText("* Passe da Realeza não ocupa vaga no torneio.")).toBeInTheDocument();
  expect(screen.getAllByText(/incompleto: 1/)).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Buscar por nome, tag ou número da inscrição"), { target: { value: "nobody" } });
  expect(screen.getByText("Passe da Realeza*")).toBeInTheDocument();
});

it("shows discount deductions and the after-discounts subtotal", async () => {
  vi.mocked(getRegistrationSummary).mockResolvedValueOnce({
    ...summary,
    money: { ...summary.money, registration_prices: { amount: "200.00", complete: true, missing_registration_count: 0 },
      discounts: { amount: "50.00", complete: true, missing_registration_count: 0 },
      after_discounts: { amount: "150.00", complete: true, missing_registration_count: 0 },
      received: { amount: "150.00", complete: true, missing_registration_count: 0 } },
  });
  renderWithQuery(<MemoryRouter initialEntries={["/staff/tournaments/42/athletes"]}><Routes><Route path="/staff/tournaments/:tournamentId/athletes" element={<StaffAthletesRoute />} /></Routes></MemoryRouter>);
  expect(await screen.findByRole("columnheader", { name: "Descontos" })).toBeInTheDocument();
  expect(screen.getByRole("columnheader", { name: "Após descontos" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: /−R\$\s*50,00/ })).toBeInTheDocument();
  expect(screen.getAllByRole("cell", { name: /R\$\s*150,00/ })).toHaveLength(2);
});

it.each(["ANA", "Lia", "r1", "  mYsTa  ", "NEOPH"])("finds the athlete by name, social name, registration number or assigned tag: %s", async search => {
  const registration = { product_name: "Plena", registration_status: "confirmed", parental_consent_required: false };
  vi.mocked(listStaffRegistrations).mockResolvedValueOnce([
    { ...registration, registration_number: "R1", full_name: "Ana", social_name: "Lia", tags: [
      { id: 1, tournament_id: 42, name: "Mystai", eligibility_description: "First category" },
      { id: 2, tournament_id: 42, name: "Neophytoi", eligibility_description: "Second category" },
    ] },
    { ...registration, registration_number: "R2", full_name: "Bruno", social_name: null, tags: [] },
    { ...registration, registration_number: "R3", full_name: "Carlos", social_name: null, tags: [
      { id: 3, tournament_id: 42, name: "Veteran", eligibility_description: "Mystai is not assigned" },
    ] },
  ]);
  renderWithQuery(<MemoryRouter initialEntries={["/staff/tournaments/42/athletes"]}><Routes><Route path="/staff/tournaments/:tournamentId/athletes" element={<StaffAthletesRoute />} /></Routes></MemoryRouter>);
  expect(await screen.findByRole("rowheader", { name: "Lia" })).toBeInTheDocument();
  const input = screen.getByLabelText("Buscar por nome, tag ou número da inscrição");
  fireEvent.change(input, { target: { value: search } });
  expect(screen.getByRole("rowheader", { name: "Lia" })).toBeInTheDocument();
  expect(screen.queryByRole("rowheader", { name: "Bruno" })).not.toBeInTheDocument();
  expect(screen.queryByRole("rowheader", { name: "Carlos" })).not.toBeInTheDocument();
  expect(screen.getAllByRole("link", { name: "Gerenciar inscrição" })).toHaveLength(1);
  fireEvent.change(input, { target: { value: "unassigned tag" } });
  expect(screen.getByText("Nenhum atleta encontrado para esta busca.")).toBeInTheDocument();
  fireEvent.change(input, { target: { value: "   " } });
  expect(screen.getAllByRole("link", { name: "Gerenciar inscrição" })).toHaveLength(3);
});

it("combines type, payment and tag filters, clears them, and sorts without changing summary totals", async () => {
  const registration = { parental_consent_required: false, social_name: null, tags: [] };
  vi.mocked(listStaffRegistrations).mockResolvedValueOnce([
    { ...registration, full_name: "Bruno", registration_number: "R2", product_name: "Plena", registration_status: "cancelled", payment_status: "confirmed", tags: [{ id: 1, tournament_id: 42, name: "Mystai", eligibility_description: "" }] },
    { ...registration, full_name: "Ana", registration_number: "R10", product_name: "Plena", registration_status: "waitlist", payment_status: "confirmed" },
    { ...registration, full_name: "Carlos", registration_number: "R3", product_name: null, registration_status: "confirmed", payment_status: "awaiting_payment" },
  ]);
  renderWithQuery(<MemoryRouter initialEntries={["/staff/tournaments/42/athletes"]}><Routes><Route path="/staff/tournaments/:tournamentId/athletes" element={<StaffAthletesRoute />} /></Routes></MemoryRouter>);
  expect(await screen.findByText("Exibindo 3 de 3 inscrições")).toBeInTheDocument();
  const type = screen.getByLabelText("Tipo de inscrição");
  const payment = screen.getByLabelText("Situação do pagamento");
  fireEvent.change(type, { target: { value: JSON.stringify("Plena") } });
  fireEvent.change(payment, { target: { value: "confirmed" } });
  expect(screen.getByText("Exibindo 2 de 3 inscrições")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Buscar por nome, tag ou número da inscrição"), { target: { value: "mystai" } });
  expect(screen.getByText("Exibindo 1 de 3 inscrições")).toBeInTheDocument();
  expect(screen.getByRole("rowheader", { name: "Bruno" })).toBeInTheDocument();
  expect(screen.queryByRole("rowheader", { name: "Ana" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Gerenciar inscrição" })).toHaveAttribute("href", "/staff/tournaments/42/athletes/R2");
  expect(screen.getByText(/Inscrições totais: 1/)).toBeInTheDocument();
  fireEvent.change(payment, { target: { value: "awaiting_payment" } });
  expect(screen.getByText("Nenhum atleta encontrado para esta busca.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Exibir todas as inscrições" }));
  expect(screen.getByText("Exibindo 3 de 3 inscrições")).toBeInTheDocument();
  fireEvent.change(type, { target: { value: "null" } });
  expect(screen.getByText("Exibindo 1 de 3 inscrições")).toBeInTheDocument();
  expect(screen.getByRole("rowheader", { name: "Carlos" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
  expect(screen.getAllByRole("rowheader").map(cell => cell.textContent)).toEqual(["Total", "Ana", "Bruno", "Carlos"]);
  fireEvent.click(screen.getByRole("button", { name: "Inscrição" }));
  expect(screen.getAllByRole("rowheader").map(cell => cell.textContent)).toEqual(["Total", "Bruno", "Carlos", "Ana"]);
  expect(screen.getByRole("columnheader", { name: "Inscrição" })).toHaveAttribute("aria-sort", "ascending");
  fireEvent.click(screen.getByRole("button", { name: "Inscrição" }));
  expect(screen.getAllByRole("rowheader").map(cell => cell.textContent)).toEqual(["Total", "Ana", "Carlos", "Bruno"]);
  expect(screen.getByRole("columnheader", { name: "Inscrição" })).toHaveAttribute("aria-sort", "descending");
  fireEvent.click(screen.getByRole("button", { name: "Atleta" }));
  expect(screen.getAllByRole("rowheader").map(cell => cell.textContent)).toEqual(["Total", "Ana", "Bruno", "Carlos"]);
  fireEvent.click(screen.getByRole("button", { name: "Atleta" }));
  expect(screen.getAllByRole("rowheader").map(cell => cell.textContent)).toEqual(["Total", "Carlos", "Bruno", "Ana"]);
  fireEvent.click(screen.getByRole("button", { name: "Tipo de inscrição" }));
  expect(screen.getAllByRole("rowheader").map(cell => cell.textContent)).toEqual(["Total", "Bruno", "Ana", "Carlos"]);
  fireEvent.click(screen.getByRole("button", { name: "Tipo de inscrição" }));
  expect(screen.getAllByRole("rowheader").map(cell => cell.textContent).at(-1)).toBe("Carlos");
  fireEvent.click(screen.getByRole("button", { name: "Pagamento" }));
  expect(screen.getAllByRole("rowheader").map(cell => cell.textContent)).toEqual(["Total", "Carlos", "Bruno", "Ana"]);
  fireEvent.click(screen.getByRole("button", { name: "Tags" }));
  expect(screen.getAllByRole("rowheader").map(cell => cell.textContent)[1]).toBe("Bruno");
  expect(screen.queryByLabelText("Ordenar por")).not.toBeInTheDocument();
});
