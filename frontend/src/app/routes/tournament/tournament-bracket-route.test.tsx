import { afterEach, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import TournamentBracketRoute from "@/app/routes/tournament/tournament-bracket-route";
import { LanguageProvider } from "@/components/language-provider";
import { renderWithQuery } from "@/testing/render-with-query";

vi.mock("@/lib/supabase-client", () => ({ supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: null }, error: null })) } } }));
vi.mock("@/features/auth/hooks/use-auth-session", () => ({ useAuthSession: () => ({ session: null, authReady: true }) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("shows the tournament cover on the public overview", async () => {
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const body = url.endsWith("/bracket-cover") ? { url: "https://example.test/cover.png" }
      : url.endsWith("/brackets") ? { id: 1, name: "Torneio das Flores", starts_at: "2027-02-23T12:00:00Z", location: null, description: "", disciplines: [] }
      : {};
    return new Response(JSON.stringify(body));
  }));
  renderWithQuery(
    <LanguageProvider>
      <MemoryRouter initialEntries={["/tournaments/1"]}>
        <Routes><Route path="/tournaments/:tournamentId" element={<TournamentBracketRoute />} /></Routes>
      </MemoryRouter>
    </LanguageProvider>,
  );
  expect(await screen.findByRole("img", { name: /Torneio das Flores/ })).toHaveAttribute("src", "https://example.test/cover.png");
});
