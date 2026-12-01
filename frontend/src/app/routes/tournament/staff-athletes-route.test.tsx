import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { renderWithQuery } from "@/testing/render-with-query";
import { getRegistrationSummary, listStaffRegistrations } from "@/features/tournament/api/tournaments";
import { StaffAthletesRoute } from "@/app/routes/tournament/staff-athletes-route";

vi.mock("@/features/auth/hooks/use-auth-session", () => ({ useAuthSession: () => ({ session: { access_token: "token", user: { id: "staff" } } }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ language: "pt" }) }));
vi.mock("@/features/tournament/components/tournament-tags", () => ({ RegistrationTags: ({ staff }: { staff: boolean }) => <p>{staff ? "Staff tag controls" : "Owner tag controls"}</p>, TagPills: () => null }));
const summary = { tournament_id: 42, generated_at: "2026-12-01", counts: { total: 1, confirmed: 1, cancelled: 0, occupied_seats: 1 }, capacity: 64 as number | null, remaining_seats: 63 as number | null, money: { currency: "BRL" as const, registration_prices: { amount: "100.00", complete: true, missing_registration_count: 0 }, received: { amount: "100.00", complete: true, missing_registration_count: 0 } }, products: [] };
vi.mock("@/features/tournament/api/tournaments", () => ({
  getRegistrationSummary: vi.fn(async () => summary),
  listStaffRegistrations: vi.fn(async () => [{ product_name: "Plena" as string | null, registration_number: "R1", full_name: "Ana", social_name: null, registration_status: "confirmed", parental_consent_required: true, tags: [] }]),
  getOwnRegistration: async () => ({ registration_number: "R1", registration_status: "cancelled", tournament_id: 42, full_name: "Ana", email: "ana@example.test", birth_date: "2000-01-01", identity_document_type: "passport", identity_document_number: "123", phone: "123", city: "Cidade", country: "Brasil", hema_experience_description: "2 anos", previous_tournament_count: 0, emergency_contact_name: "Contato", emergency_contact_phone: "456" }),
  getTournament: async () => ({ id: 42 }),
  updateRegistrationDetails: async () => undefined,
  RegistrationRequestError: class extends Error {},
}));
afterEach(cleanup);

it("opens registration management from the athlete list with details and staff tag controls", async () => {
  renderWithQuery(<MemoryRouter initialEntries={["/staff/tournaments/42/athletes"]}><Routes><Route path="/staff/tournaments/:tournamentId/athletes" element={<StaffAthletesRoute />} /><Route path="/staff/tournaments/:tournamentId/athletes/:registrationNumber" element={<StaffAthletesRoute />} /></Routes></MemoryRouter>);
  expect(await screen.findByText(/Termo de responsabilidade assinado pendente/)).toBeInTheDocument();
  fireEvent.click(await screen.findByRole("link", { name: "Gerenciar inscrição" }));
  expect(await screen.findByDisplayValue("Ana")).toBeInTheDocument();
  expect(screen.getByText("Staff tag controls")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "← Atletas do torneio" }));
  expect(await screen.findByRole("link", { name: "Gerenciar inscrição" })).toBeInTheDocument();
});

it("shows purchased offering and tournament totals even when search has no matches", async () => {
  renderWithQuery(<MemoryRouter initialEntries={["/staff/tournaments/42/athletes"]}><Routes><Route path="/staff/tournaments/:tournamentId/athletes" element={<StaffAthletesRoute />} /></Routes></MemoryRouter>);
  expect(await screen.findByText("Plena")).toBeInTheDocument();
  expect((await screen.findByText(/Inscrições totais: 1/)).parentElement).toHaveTextContent("Confirmadas: 1");
  fireEvent.change(screen.getByLabelText("Buscar por nome ou número da inscrição"), { target: { value: "nobody" } });
  expect(screen.getByText("Nenhum atleta encontrado para esta busca.")).toBeInTheDocument();
  expect(screen.getByText(/Inscrições totais: 1/).parentElement).toHaveTextContent("Confirmadas: 1");
});


it("shows an unlimited capacity and zero registrations in the summary", async () => {
  vi.mocked(getRegistrationSummary).mockResolvedValueOnce({ ...summary, counts: { total: 0, confirmed: 0, cancelled: 0, occupied_seats: 0 }, capacity: null, remaining_seats: null });
  renderWithQuery(<MemoryRouter initialEntries={["/staff/tournaments/42/athletes"]}><Routes><Route path="/staff/tournaments/:tournamentId/athletes" element={<StaffAthletesRoute />} /></Routes></MemoryRouter>);
  expect((await screen.findByText(/Inscrições totais: 0/)).parentElement).toHaveTextContent("Confirmadas: 0");
});


it("shows a missing historical product and retries unavailable totals", async () => {
  vi.mocked(listStaffRegistrations).mockResolvedValueOnce([{ product_name: null, registration_number: "R1", full_name: "Ana", social_name: null, registration_status: "confirmed", parental_consent_required: false, tags: [] }]);
  vi.mocked(getRegistrationSummary).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ...summary, counts: { total: 1, confirmed: 0, cancelled: 0, occupied_seats: 0 }, capacity: 0, remaining_seats: 0 });
  renderWithQuery(<MemoryRouter initialEntries={["/staff/tournaments/42/athletes"]}><Routes><Route path="/staff/tournaments/:tournamentId/athletes" element={<StaffAthletesRoute />} /></Routes></MemoryRouter>);
  expect(await screen.findByText("Indisponível")).toBeInTheDocument();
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
  fireEvent.change(screen.getByLabelText("Buscar por nome ou número da inscrição"), { target: { value: "nobody" } });
  expect(screen.getByText("Passe da Realeza*")).toBeInTheDocument();
});
