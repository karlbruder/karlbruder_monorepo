import { cleanup, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import HomeRoute from "@/app/routes/home-route";
import { getTournaments } from "@/features/tournament/api/catalog-tournaments";
import { listPersonalRegistrations } from "@/features/tournament/api/personal-registrations";
import { renderWithQuery } from "@/testing/render-with-query";

vi.mock("@/features/auth/hooks/use-auth-session", () => ({ useAuthSession: () => ({ session: { user: { id: "athlete", app_metadata: {} } } }) }));
vi.mock("@/features/tournament/api/catalog-tournaments", () => ({ getTournaments: vi.fn() }));
vi.mock("@/features/tournament/api/personal-registrations", () => ({ listPersonalRegistrations: vi.fn() }));

const event = (id: number, year: number) => ({ id, name: `Tournament ${id}`, starts_at: `${year}-01-01T12:00:00Z`, ends_at: `${year}-01-02T12:00:00Z`, location: null, registration_opens_on: null, registration_closes_on: null, is_registration_closed: false });
const registration = (id: number) => ({ tournament_id: id, tournament_name: `Tournament ${id}`, registration_number: `R${id}`, registration_status: "confirmed" });
const show = () => renderWithQuery(<MemoryRouter><HomeRoute /></MemoryRouter>);

beforeEach(() => { vi.mocked(getTournaments).mockReset(); vi.mocked(listPersonalRegistrations).mockReset(); });
afterEach(cleanup);

it("highlights the next tournament even without a registration and excludes it from the other sections", async () => {
  vi.mocked(getTournaments).mockResolvedValue([event(2, 2099), event(1, 2098), event(3, 2000)]);
  vi.mocked(listPersonalRegistrations).mockResolvedValue([registration(2)]);
  show();
  const next = await screen.findByRole("region", { name: "Próxima competição" });
  expect(await within(next).findByRole("heading", { name: "Tournament 1" })).toBeInTheDocument();
  expect(within(next).getByRole("link", { name: /Ver torneio/ })).toHaveAttribute("href", "/tournaments/1");
  const mine = await screen.findByRole("region", { name: "Minhas inscrições" });
  expect(within(mine).getByText("Tournament 2")).toBeInTheDocument();
  const explore = screen.getByRole("region", { name: "Explorar torneios" });
  expect(within(explore).queryByText("Tournament 1")).not.toBeInTheDocument();
  expect(within(explore).getByText("Tournament 2")).toBeInTheDocument();
});

it("shows the highlighted tournament registration there and hides sections without other entries", async () => {
  vi.mocked(getTournaments).mockResolvedValue([event(1, 2098)]);
  vi.mocked(listPersonalRegistrations).mockResolvedValue([registration(1)]);
  show();
  const next = await screen.findByRole("region", { name: "Próxima competição" });
  expect(await within(next).findByRole("link", { name: "Acompanhar inscrição" })).toHaveAttribute("href", "/tournaments/1/registration?registration_number=R1");
  expect(screen.queryByRole("region", { name: "Minhas inscrições" })).not.toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Explorar torneios" })).not.toBeInTheDocument();
});

it("does not treat a failed registration request as an empty list", async () => {
  vi.mocked(getTournaments).mockResolvedValue([event(1, 2098)]);
  vi.mocked(listPersonalRegistrations).mockRejectedValue(new Error("offline"));
  show();
  expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar suas inscrições");
  expect(screen.queryByRole("region", { name: "Minhas inscrições" })).not.toBeInTheDocument();
});
