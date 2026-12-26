import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigationType } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Session } from "@supabase/supabase-js";
import AppRouter from "@/app/router";
import { LanguageProvider } from "@/components/language-provider";
import * as api from "@/features/brackets/api/bracket";
import type { Bracket, Match } from "@/features/brackets/api/bracket";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";

vi.mock("@/features/auth/hooks/use-auth-session", () => ({ useAuthSession: vi.fn() }));

const match: Match = { id: 91, a: 1, b: 2, exchanges: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal" };
const data: Bracket = {
  revision: 1, disciplines: [], standings: [], final_standings: [], round_standings: {},
  state: {
    points: { limbs: 1, torso: 3, head: 3 },
    participants: [1, 2].map(id => ({ id, name: id === 1 ? "Ana" : "Bia", club: "", active: true })),
    qualification: [{ number: 1, matches: [match], bye: null, closed: false, published: true }],
    finals: [], qualification_ties: [], final_ties: [], qualification_round_count: 1, completed: false, published: false,
  },
};

function Location() {
  const location = useLocation();
  const navigationType = useNavigationType();
  return <output data-testid="location" data-navigation-type={navigationType}>{location.pathname}{location.search}</output>;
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
  vi.spyOn(api, "getOverview").mockResolvedValue({ id: 1, name: "Event", description: null, location: null, starts_at: "2027-01-01", disciplines: [{ discipline: "longsword", points: data.state.points }] });
  vi.spyOn(api, "getBracket").mockResolvedValue(data);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); window.localStorage.clear(); });

it.each([undefined, "member", "admin"])("opens a read-only match page from bracket for %s viewers and returns to its discipline", async role => {
  open("/tournaments/1?view=qualification&discipline=longsword", role);
  fireEvent.click(await screen.findByRole("button", { name: /Round 1.*0 of 1 matches completed/ }));
  fireEvent.click(screen.getByRole("button", { name: /View details/ }));
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(screen.getByTestId("location")).toHaveTextContent("/tournaments/1/matches/91?view=qualification&discipline=longsword");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Start match" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Back to brackets/ }));
  expect(screen.getByTestId("location")).toHaveAttribute("data-navigation-type", "POP");
  expect(screen.getByTestId("location")).toHaveTextContent("/tournaments/1?view=qualification&discipline=longsword");
});

it("loads a direct staff match URL with scoring controls", async () => {
  open("/staff/tournaments/1/brackets/matches/91?discipline=longsword", "admin");
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Start match" })).toBeInTheDocument();
  expect(api.getBracket).toHaveBeenCalledWith(1, "longsword", expect.anything(), "account");
});

it("loads a direct public match URL without management controls", async () => {
  open("/tournaments/1/matches/91?discipline=longsword");
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Start match" })).not.toBeInTheDocument();
  expect(api.getBracket).toHaveBeenCalledWith(1, "longsword", expect.anything(), undefined);
});

it("selects the discipline from a direct match link instead of the first configured discipline", async () => {
  vi.mocked(api.getOverview).mockResolvedValue({
    id: 1, name: "Event", description: null, location: null, starts_at: "2027-01-01",
    disciplines: [
      { discipline: "longsword", points: data.state.points },
      { discipline: "sabre", points: data.state.points },
    ],
  });
  open("/tournaments/1/matches/91?discipline=sabre");
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(api.getBracket).toHaveBeenCalledWith(1, "sabre", expect.anything(), undefined);
});

it("does not interpret the legacy modality parameter on a direct match link", async () => {
  vi.mocked(api.getOverview).mockResolvedValue({
    id: 1, name: "Event", description: null, location: null, starts_at: "2027-01-01",
    disciplines: [
      { discipline: "longsword", points: data.state.points },
      { discipline: "sabre", points: data.state.points },
    ],
  });
  open("/tournaments/1/matches/91?modality=sabre");
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(api.getBracket).toHaveBeenCalledWith(1, "longsword", expect.anything(), undefined);
});

it("shows an unavailable state for a match absent from the selected bracket", async () => {
  open("/tournaments/1/matches/999?discipline=longsword");
  expect(await screen.findByRole("alert")).toHaveTextContent("Match unavailable.");
  expect(screen.queryByRole("heading", { name: / × / })).not.toBeInTheDocument();
});

it("denies a nonstaff account access to staff match details", async () => {
  open("/staff/tournaments/1/brackets/matches/91?discipline=longsword", "member");
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(api.getBracket).not.toHaveBeenCalled();
});

it("navigates from staff bracket to the match management page", async () => {
  open("/staff/tournaments/1/brackets?discipline=longsword", "admin");
  fireEvent.click(await screen.findByRole("button", { name: /View details/ }));
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
  expect(screen.getByTestId("location")).toHaveTextContent("/staff/tournaments/1/brackets/matches/91?discipline=longsword");
  expect(screen.getByRole("button", { name: "Start match" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Back to brackets/ }));
  expect(screen.getByTestId("location")).toHaveAttribute("data-navigation-type", "POP");
  expect(screen.getByTestId("location")).toHaveTextContent("/staff/tournaments/1/brackets?discipline=longsword");
});

it.each(["finals", "qualification_ties", "final_ties", "tag_ties"] as const)("loads a direct match link in the %s phase", async phase => {
  vi.mocked(api.getBracket).mockResolvedValue({ ...data, state: { ...data.state, qualification: [], [phase]: data.state.qualification } });
  open("/tournaments/1/matches/91?discipline=longsword");
  expect(await screen.findByRole("heading", { name: / × / })).toBeInTheDocument();
});

it("retains the mixed-action draft after a failed provisional save and uses the saved revision on the next save", async () => {
  const startedMatch = { ...match, started_at: new Date().toISOString() };
  const current = { ...data, state: { ...data.state, qualification: [{ ...data.state.qualification[0], matches: [startedMatch] }] } };
  vi.mocked(api.getBracket).mockResolvedValue(current);
  const savedKinds = ["head", "double", "afterblow", "inconclusive", "ringout"];
  const savedMatch = { ...startedMatch, score_a: 3, exchanges: savedKinds.map(kind => ({ side: kind === "head" ? "a" : "none", kind, occurred_at: new Date().toISOString() })) } as Match;
  const saved = { ...current, revision: 2, state: { ...current.state, qualification: [{ ...current.state.qualification[0], matches: [savedMatch] }] } };
  const mutate = vi.spyOn(api, "mutateBracket")
    .mockRejectedValueOnce(new api.BracketRequestError(undefined, 500))
    .mockResolvedValue(saved);
  open("/staff/tournaments/1/brackets/matches/91?discipline=longsword", "admin");
  await screen.findByRole("heading", { name: / × / });
  fireEvent.click(screen.getAllByRole("button", { name: "Head +3" })[0]);
  for (const name of ["Double", "Afterblow", "Inconclusive", "Ringout"]) fireEvent.click(screen.getByRole("button", { name }));
  fireEvent.click(screen.getByRole("button", { name: "Save provisional score" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Score not saved");
  expect(screen.getByRole("alert")).toHaveTextContent("Your changes are still on this screen");
  expect(screen.queryByText("Provisional score saved.")).not.toBeInTheDocument();
  expect(screen.getByText("5 of 7 exchanges")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Retry saving score" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Retry saving score" }));
  expect(await screen.findByText("Provisional score saved.")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  const payload = mutate.mock.calls[1][3] as { revision: number; confirmed: boolean; exchanges: { kind: string }[] };
  expect(payload.revision).toBe(1);
  expect(payload.confirmed).toBe(false);
  expect(payload.exchanges.map(entry => entry.kind)).toEqual(savedKinds);
  expect(screen.getByText("Last saved score: 3 × 0")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
  expect(screen.queryByText("Provisional score saved.")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save provisional score" }));
  await waitFor(() => expect(mutate.mock.calls[2][3]).toEqual(expect.objectContaining({ revision: 2, confirmed: false })));
});


it.each([
  ["/tournaments/1/matches/91?discipline=longsword", undefined, "/tournaments/1?discipline=longsword"],
  ["/staff/tournaments/1/brackets/matches/91?discipline=longsword", "admin", "/staff/tournaments/1/brackets?discipline=longsword"],
])("returns a directly opened match to its bracket without relying on earlier browser history", async (path, role, destination) => {
  open(path!, role);
  await screen.findByRole("heading", { name: / × / });
  fireEvent.click(screen.getByRole("button", { name: /Back to brackets/ }));
  expect(screen.getByTestId("location")).toHaveTextContent(destination!);
});

it("keeps the live score and clock in the header while hiding main navigation", async () => {
  const startedMatch = { ...match, started_at: new Date().toISOString() };
  vi.mocked(api.getBracket).mockResolvedValue({ ...data, state: { ...data.state, qualification: [{ ...data.state.qualification[0], matches: [startedMatch] }] } });
  open("/staff/tournaments/1/brackets/matches/91?discipline=longsword", "admin");
  const heading = await screen.findByRole("heading", { name: "Ana × Bia" });
  const header = heading.closest("header")!;
  expect(within(header).getByRole("timer")).toBeInTheDocument();
  expect(within(header).getByText("Qualification · Round 1")).toBeInTheDocument();
  expect(within(header).getByText("In progress")).toBeInTheDocument();
  expect(screen.queryByRole("navigation", { name: "Main navigation" })).not.toBeInTheDocument();
  expect(screen.getByLabelText("Preferences and account")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Match video", { selector: "summary" }));
  expect(screen.getByRole("checkbox", { name: "Publication of the video is authorized." })).toBeChecked();
  fireEvent.click(screen.getAllByRole("button", { name: "Head +3" })[0]);
  expect(within(header).getByRole("status", { name: "Match score" })).toHaveTextContent("3:0");
  expect(screen.getByText("Last saved score: 0 × 0")).toBeInTheDocument();
});
