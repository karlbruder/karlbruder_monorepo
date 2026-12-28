import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithQuery } from "@/testing/render-with-query";
import { getSelection, getTags, saveSelection } from "@/features/tournament/api/tournament-tags";
import { RegistrationTags } from "@/features/tournament/components/registration-tags";
import { i18n } from "@/lib/i18n";

vi.mock("@/features/tournament/api/tournament-tags", async original => ({
  ...await original<typeof import("@/features/tournament/api/tournament-tags")>(),
  getTags: vi.fn(), getSelection: vi.fn(), saveSelection: vi.fn(),
}));
const tag = { id: 3, tournament_id: 42, name: "Mystai", eligibility_description: "Primeira competição" };
const props = { userId: "owner", tournamentId: 42 };
beforeEach(() => { vi.mocked(getTags).mockResolvedValue([tag]); vi.mocked(getSelection).mockResolvedValue([]); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("saves a participant's selected tags and displays the eligibility description", async () => {
  vi.mocked(saveSelection).mockResolvedValue([tag]);
  renderWithQuery(<RegistrationTags {...props} number="T42-1" />);
  fireEvent.click(await screen.findByRole("checkbox", { name: /Mystai Primeira competição/ }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar tags" }));
  await waitFor(() => expect(saveSelection).toHaveBeenCalledWith("owner", 42, "T42-1", [3]));
  expect(await screen.findByText("Tags salvas.")).toBeInTheDocument();
});

it("shows saved tags but disables participant editing after closure", async () => {
  vi.mocked(getSelection).mockResolvedValue([tag]);
  renderWithQuery(<RegistrationTags {...props} number="T42-1" closed />);
  expect(await screen.findByRole("checkbox", { name: /Mystai/ })).toBeDisabled();
  expect(screen.getByText(/não pode mais alterar/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Salvar tags" })).not.toBeInTheDocument();
});

it("hides athlete tags when the tournament has none", async () => {
  vi.mocked(getTags).mockResolvedValue([]);
  const { container } = renderWithQuery(<RegistrationTags {...props} number="T42-1" />);
  await waitFor(() => expect(getTags).toHaveBeenCalled());
  await waitFor(() => expect(container).toBeEmptyDOMElement());
});

it("keeps staff-entered descriptions unchanged in the English interface", async () => {
  await i18n.changeLanguage("en");
  renderWithQuery(<RegistrationTags {...props} number="T42-1" />);
  expect(await screen.findByText("Primeira competição")).toBeInTheDocument();
});
