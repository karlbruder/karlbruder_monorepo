import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Session } from "@supabase/supabase-js";
import AppRouter from "@/app/router";
import { LanguageProvider } from "@/components/language-provider";
import * as api from "@/features/brackets/api/competition";
import type { Competition, Match } from "@/features/brackets/api/competition";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";

vi.mock("@/features/auth/hooks/use-auth-session", () => ({ useAuthSession: vi.fn() }));

const match: Match = { id: 91, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" };
const data: Competition = {
  revision: 1, modalities: [], standings: [], final_standings: [], round_standings: {},
  state: {
    points: { limbs: 1, torso: 3, head: 3 },
    participants: [1, 2].map(id => ({ id, name: id === 1 ? "Ana" : "Bia", club: "", active: true })),
    qualification: [{ number: 1, matches: [match], bye: null, closed: false, published: true }],
    finals: [], qualification_ties: [], final_ties: [], qualification_round_count: 1, completed: false, published: false,
  },
};

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}{location.search}</output>;
}

function open(path: string, role?: string) {
  vi.mocked(useAuthSession).mockReturnValue({
    authReady: true,
    session: role ? { access_token: "test", refresh_token: "test", expires_in: 3600, token_type: "bearer", user: { id: "account", aud: "authenticated", created_at: "2026-01-01", app_metadata: { karlbruder_role: role }, user_metadata: {} } } as Session : null,
  } as ReturnType<typeof useAuthSession>);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><LanguageProvider><MemoryRouter initialEntries={[path]}><AppRouter /><Location /></MemoryRouter></LanguageProvider></QueryClientProvider>);
}

beforeEach(() => {
  window.localStorage.setItem("registrationLanguage", "en");
  vi.spyOn(api, "getOverview").mockResolvedValue({ id: 1, name: "Event", description: null, location: null, starts_at: "2027-01-01", modalities: [{ modality: "longsword", points: data.state.points }] });
  vi.spyOn(api, "getCompetition").mockResolvedValue(data);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); window.localStorage.clear(); });

it.each([undefined, "member", "admin"])("opens a read-only match page from competition for %s viewers and returns to its discipline", async role => {
  open("/tournaments/1?view=qualification&modality=longsword", role);
  fireEvent.click(await screen.findByRole("button", { name: /Round 1.*0 of 1 matches completed/ }));
  fireEvent.click(screen.getByRole("button", { name: /View details/ }));
  expect(await screen.findByRole("heading", { name: "Match details" })).toBeInTheDocument();
  expect(screen.getByTestId("location")).toHaveTextContent("/tournaments/1/matches/91?view=qualification&modality=longsword");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Start match" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Back to competition/ }));
  expect(screen.getByTestId("location")).toHaveTextContent("/tournaments/1?view=qualification&modality=longsword");
});

it("loads a direct staff match URL with scoring controls", async () => {
  open("/staff/tournaments/1/competition/matches/91?modality=longsword", "admin");
  expect(await screen.findByRole("heading", { name: "Match details" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Start match" })).toBeInTheDocument();
  expect(api.getCompetition).toHaveBeenCalledWith(1, "longsword", expect.anything(), "account");
});

it("loads a direct public match URL without management controls", async () => {
  open("/tournaments/1/matches/91?modality=longsword");
  expect(await screen.findByRole("heading", { name: "Match details" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Start match" })).not.toBeInTheDocument();
  expect(api.getCompetition).toHaveBeenCalledWith(1, "longsword", expect.anything(), undefined);
});

it("shows an unavailable state for a match absent from the selected competition", async () => {
  open("/tournaments/1/matches/999?modality=longsword");
  expect(await screen.findByRole("alert")).toHaveTextContent("Match unavailable.");
  expect(screen.queryByRole("heading", { name: "Match details" })).not.toBeInTheDocument();
});

it("denies a nonstaff account access to staff match details", async () => {
  open("/staff/tournaments/1/competition/matches/91?modality=longsword", "member");
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(api.getCompetition).not.toHaveBeenCalled();
});

it("navigates from staff competition to the match management page", async () => {
  open("/staff/tournaments/1/competition?modality=longsword", "admin");
  fireEvent.click(await screen.findByRole("button", { name: /View details/ }));
  expect(await screen.findByRole("heading", { name: "Match details" })).toBeInTheDocument();
  expect(screen.getByTestId("location")).toHaveTextContent("/staff/tournaments/1/competition/matches/91?modality=longsword");
  expect(screen.getByRole("button", { name: "Start match" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Back to competition/ }));
  expect(screen.getByTestId("location")).toHaveTextContent("/staff/tournaments/1/competition?modality=longsword");
});

it.each(["finals", "qualification_ties", "final_ties", "tag_ties"] as const)("loads a direct match link in the %s phase", async phase => {
  vi.mocked(api.getCompetition).mockResolvedValue({ ...data, state: { ...data.state, qualification: [], [phase]: data.state.qualification } });
  open("/tournaments/1/matches/91?modality=longsword");
  expect(await screen.findByRole("heading", { name: "Match details" })).toBeInTheDocument();
});
