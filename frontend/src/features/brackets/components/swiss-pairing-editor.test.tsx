import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { CompetitionRequestError, type Match, type Round } from "@/features/brackets/api/competition";
import { SwissPairingEditor } from "@/features/brackets/components/swiss-pairing-editor";

afterEach(() => { cleanup(); window.localStorage.clear(); });

it("shows the pairing exception in English without the server message", async () => {
  window.localStorage.setItem("registrationLanguage", "en");
  const match: Match = { id: "m", a: 1, b: 2, assaults: [], score_a: 0, score_b: 0, confirmed: false, video: "", outcome: "normal", yellow_a: 0, yellow_b: 0, red_a: 0, red_b: 0 };
  const round: Round = { number: 1, matches: [match], bye: null, published: false, closed: false };
  const participants = [1, 2].map(id => ({ id, name: String(id), club: String(id), active: true }));
  const act = vi.fn().mockRejectedValue(new CompetitionRequestError("PAIRING_AUTHORIZATION_REQUIRED", 409));
  render(<LanguageProvider><SwissPairingEditor round={round} participants={participants} prior={[]} busy={false} act={act} onDirtyChange={vi.fn()} /></LanguageProvider>);
  fireEvent.click(screen.getByText("Review and edit pairings"));
  fireEvent.click(screen.getByRole("button", { name: "Validate and save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("authorize the rematch exception");
  expect(screen.getByText("Pairing exception")).toBeInTheDocument();
});
