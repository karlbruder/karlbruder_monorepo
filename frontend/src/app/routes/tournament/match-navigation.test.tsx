import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigationType } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Session } from "@supabase/supabase-js";
import AppRouter from "@/app/router";
import { LanguageProvider } from "@/components/language-provider";
import * as bracketApi from "@/features/brackets/api/bracket";
import * as matchesApi from "@/features/brackets/api/matches";
import * as tournaments from "@/features/tournament/api/tournament-event";
import * as staffBracketApi from "@/features/brackets/staff/api/bracket";
import * as staffMatchesApi from "@/features/brackets/staff/api/matches";
import { BracketRequestError } from "@/features/brackets/api/request";
import type { Bracket, Match } from "@/features/brackets/api/schemas";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";

vi.mock("@/features/auth/hooks/use-auth-session", () => ({ useAuthSession: vi.fn() }));

const match: Match = { id: 91, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" };
const data: Bracket = {
  revision: 1, disciplines: [], standings: [], final_standings: [], round_standings: {},
  state: {
    points: { limbs: 1, torso: 3, head: 3 },
    participants: [1, 2].map(id => ({ id, name: id === 1 ? "Ana" : "Bia", club: "", active: true })),
    qualification: [{ id: 1, number: 1, matches: [match], bye: null, closed: false, published: true }],
    finals: [], qualification_ties: [], final_ties: [], qualification_round_count: 1, completed: false, published: false,
  },
};

function Location() {
  const location = useLocation();
  const navigationType = useNavigationType();
  return <output data-testid="location" data-navigation-type={navigationType}>{location.pathname}{location.search}{location.hash}</output>;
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
  vi.spyOn(tournaments, "getTournament").mockResolvedValue({ id: 1, name: "Event", slug: "event", starts_at: "2020-01-01T12:00:00Z", is_internal: false, location: null, registration_opens_on: null, registration_closes_on: null, is_registration_closed: false, equipment_requirements: null, acceptance_content: {} as never, acceptance_tokens: {} as never });
  vi.spyOn(bracketApi, "getOverview").mockResolvedValue({ id: 1, name: "Event", description: null, location: null, starts_at: "2027-01-01", disciplines: [{ discipline: "longsword", points: data.state.points }] });
  vi.spyOn(bracketApi, "getBracket").mockResolvedValue(data);
  vi.spyOn(staffBracketApi, "getStaffBracket").mockResolvedValue(data);
  const readMatch = async () => ({ revision: data.revision, discipline: "longsword", phase: "qualification" as const, round: data.state.qualification[0], match, participants: data.state.participants, penalties: [], points: data.state.points, time_limit: 180 });
  vi.spyOn(matchesApi, "getMatch").mockImplementation(readMatch);
  vi.spyOn(staffMatchesApi, "getStaffMatch").mockImplementation(readMatch);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); window.localStorage.clear(); window.sessionStorage.clear(); });

it.each([undefined, "member", "admin"])("opens a read-only match page from bracket for %s viewers and returns to its discipline", async role => {
  open("/tournaments/1?view=qualification&discipline=longsword", role);
  fireEvent.click(await screen.findByRole("button", { name: /Round 1.*0 of 1 matches completed/ }));
  fireEvent.click(screen.getByRole("button", { name: /View details/ }));
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(screen.getByTestId("location")).toHaveTextContent("/tournaments/1/matches/91");
  expect(screen.getByTestId("location").textContent).not.toContain("?");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Start match" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Back to brackets/ }));
  expect(screen.getByTestId("location")).toHaveAttribute("data-navigation-type", "POP");
  expect(screen.getByTestId("location")).toHaveTextContent("/tournaments/1?view=qualification&discipline=longsword");
});

it("loads a direct staff match URL with scoring controls", async () => {
  open("/staff/tournaments/1/brackets/matches/91", "admin");
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Start match" })).toBeInTheDocument();
  expect(staffMatchesApi.getStaffMatch).toHaveBeenCalledWith(1, 91, "account", expect.anything());
});

it("loads a direct public match URL without management controls", async () => {
  open("/tournaments/1/matches/91");
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Start match" })).not.toBeInTheDocument();
  expect(matchesApi.getMatch).toHaveBeenCalledWith(1, 91, expect.anything());
});

it("does not expose a public match before the tournament starts", async () => {
  vi.mocked(tournaments.getTournament).mockResolvedValue({ id: 1, name: "Future event", slug: "future", starts_at: "2999-01-01T12:00:00Z", is_internal: false, location: null, registration_opens_on: null, registration_closes_on: null, is_registration_closed: false, equipment_requirements: null, acceptance_content: {} as never, acceptance_tokens: {} as never });
  open("/tournaments/1/matches/91");
  expect(await screen.findByRole("alert")).toHaveTextContent("The competition is not available yet.");
  expect(matchesApi.getMatch).not.toHaveBeenCalled();
});

it("selects the discipline from a direct match link instead of the first configured discipline", async () => {
  vi.mocked(bracketApi.getOverview).mockResolvedValue({
    id: 1, name: "Event", description: null, location: null, starts_at: "2027-01-01",
    disciplines: [
      { discipline: "longsword", points: data.state.points },
      { discipline: "sabre", points: data.state.points },
    ],
  });
  vi.mocked(matchesApi.getMatch).mockImplementation(async () => ({ revision: 1, discipline: "sabre", phase: "qualification" as const, round: data.state.qualification[0], match, participants: data.state.participants, penalties: [], points: data.state.points, time_limit: 180 }));
  open("/tournaments/1/matches/91");
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(matchesApi.getMatch).toHaveBeenCalledWith(1, 91, expect.anything());
});

it("does not interpret the legacy modality parameter on a direct match link", async () => {
  vi.mocked(bracketApi.getOverview).mockResolvedValue({
    id: 1, name: "Event", description: null, location: null, starts_at: "2027-01-01",
    disciplines: [
      { discipline: "longsword", points: data.state.points },
      { discipline: "sabre", points: data.state.points },
    ],
  });
  open("/tournaments/1/matches/91?modality=sabre");
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(matchesApi.getMatch).toHaveBeenCalledWith(1, 91, expect.anything());
});

it("shows an unavailable state for a match absent from the selected bracket", async () => {
  vi.mocked(matchesApi.getMatch).mockRejectedValue(new Error("not found"));
  open("/tournaments/1/matches/999");
  expect(await screen.findByRole("alert")).toHaveTextContent("Match unavailable.");
  expect(screen.queryByRole("heading", { name: / × / })).not.toBeInTheDocument();
});

it("denies a nonstaff account access to staff match details", async () => {
  open("/staff/tournaments/1/brackets/matches/91", "member");
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(staffMatchesApi.getStaffMatch).not.toHaveBeenCalled();
  expect(matchesApi.getMatch).not.toHaveBeenCalled();
});

it("navigates from staff bracket to the match management page", async () => {
  open("/staff/tournaments/1/brackets?discipline=longsword", "admin");
  fireEvent.click(await screen.findByRole("button", { name: /View details/ }));
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(screen.getByTestId("location")).toHaveTextContent("/staff/tournaments/1/brackets/matches/91");
  expect(screen.getByTestId("location").textContent).not.toContain("?");
  expect(screen.getByRole("button", { name: "Start match" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Back to brackets/ }));
  await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/staff/tournaments/1/brackets?discipline=longsword&phase=qualification&round=1"));
});

it.each(["finals", "qualification_ties", "final_ties", "tag_ties"] as const)("loads a direct match link in the %s phase", async phase => {
  vi.mocked(matchesApi.getMatch).mockImplementation(async () => ({ revision: 1, discipline: "longsword", phase, round: data.state.qualification[0], match, participants: data.state.participants, penalties: [], points: data.state.points, time_limit: 180 }));
  open("/tournaments/1/matches/91");
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
});

it("retains a failed automatic save and uses the accepted revision for the next exchange", async () => {
  const startedMatch = { ...match, started_at: new Date().toISOString() };
  const current = { ...data, state: { ...data.state, qualification: [{ ...data.state.qualification[0], matches: [startedMatch] }] } };
  vi.mocked(staffMatchesApi.getStaffMatch).mockResolvedValue({ revision: 1, discipline: "longsword", phase: "qualification", round: current.state.qualification[0], match: startedMatch, participants: data.state.participants, penalties: [], points: data.state.points, time_limit: 180 });
  const save = vi.spyOn(staffMatchesApi, "saveMatchResult")
    .mockRejectedValueOnce(new BracketRequestError(undefined, 500))
    .mockImplementation(async (_scope, result) => ({ revision: 2, discipline: "longsword", phase: "qualification", round: current.state.qualification[0], match: { ...startedMatch, exchanges: result.exchanges, score_a: 3 }, participants: data.state.participants, penalties: [], points: data.state.points, time_limit: 180 }));
  open("/staff/tournaments/1/brackets/matches/91", "admin");
  await screen.findByRole("heading", { name: / × / });
  fireEvent.click(screen.getAllByRole("button", { name: "Head +3" })[0]);
  expect(await screen.findByRole("alert")).toHaveTextContent("Score not saved");
  expect(screen.getByRole("alert")).toHaveTextContent("Your changes are still on this screen");
  expect(screen.getByText("1 of 7 exchanges")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Retry saving score" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Retry saving score" }));
  await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  expect(save.mock.calls[1][0].revision).toBe(1);
  expect(save.mock.calls[1][1]).toEqual(expect.objectContaining({ confirmed: false }));
  expect(save.mock.calls[1][1].exchanges.map(entry => entry.kind)).toEqual(["head"]);
  fireEvent.click(screen.getByRole("button", { name: "Double" }));
  await waitFor(() => expect(save.mock.calls[2]?.[0].revision).toBe(2));
  expect(save.mock.calls[2][1]).toEqual(expect.objectContaining({ confirmed: false }));
  expect(save.mock.calls[2][1].exchanges.map(entry => entry.kind)).toEqual(["head", "double"]);
});


it.each([
  ["/tournaments/1/matches/91", undefined, "/tournaments/1?discipline=longsword&view=qualification&round=1"],
  ["/staff/tournaments/1/brackets/matches/91", "admin", "/staff/tournaments/1/brackets?discipline=longsword&phase=qualification&round=1"],
])("returns a directly opened match to its bracket without relying on earlier browser history", async (path, role, destination) => {
  open(path!, role);
  await screen.findByRole("heading", { name: / × / });
  fireEvent.click(screen.getByRole("button", { name: /Back to brackets/ }));
  expect(screen.getByTestId("location")).toHaveTextContent(destination!);
});

it("keeps the live score and clock in the header while hiding main navigation", async () => {
  const startedMatch = { ...match, started_at: new Date().toISOString() };
  vi.mocked(staffMatchesApi.getStaffMatch).mockResolvedValue({ revision: 1, discipline: "longsword", phase: "qualification", round: { ...data.state.qualification[0], matches: [startedMatch] }, match: startedMatch, participants: data.state.participants, penalties: [], points: data.state.points, time_limit: 180 });
  open("/staff/tournaments/1/brackets/matches/91", "admin");
  const heading = await screen.findByRole("heading", { name: "Ana × Bia" });
  const header = heading.closest("header")!;
  expect(within(header).getByRole("timer")).toBeInTheDocument();
  expect(within(header).getByText("Qualification · Round 1")).toBeInTheDocument();
  expect(within(header).getByText("In progress")).toBeInTheDocument();
  expect(screen.queryByRole("navigation", { name: "Main navigation" })).not.toBeInTheDocument();
  const account = screen.getByRole("button", { name: /^My account/ });
  fireEvent.click(account);
  const preferences = within(document.getElementById(account.getAttribute("aria-controls")!)!);
  expect(preferences.getByRole("group", { name: "Appearance" })).toBeVisible();
  expect(preferences.getByRole("group", { name: "Language" })).toBeVisible();
  fireEvent.keyDown(account, { key: "Escape" });
  expect(account).toHaveFocus();
  fireEvent.click(screen.getByText("Match video", { selector: "summary" }));
  expect(screen.getByRole("checkbox", { name: "Publication of the video is authorized." })).toBeChecked();
  vi.spyOn(staffMatchesApi, "saveMatchResult").mockImplementation(async () => new Promise(() => {}));
  fireEvent.click(screen.getAllByRole("button", { name: "Head +3" })[0]);
  expect(within(header).getByRole("status", { name: "Match score" })).toHaveTextContent("3:0");
  expect(screen.getByText("Saving…", { exact: true })).toBeInTheDocument();
});
