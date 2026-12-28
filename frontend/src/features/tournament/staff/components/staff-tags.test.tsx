import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithQuery } from "@/testing/render-with-query";
import { getTags, TagRequestError } from "@/features/tournament/api/tournament-tags";
import { getStaffSelection, saveStaffSelection, saveTag, deleteTag } from "@/features/tournament/staff/api/tournament-tags";
import { StaffRegistrationTags } from "@/features/tournament/staff/components/staff-registration-tags";
import { StaffTagConfiguration } from "@/features/tournament/staff/components/staff-tag-configuration";

vi.mock("@/features/tournament/api/tournament-tags", async original => ({
  ...await original<typeof import("@/features/tournament/api/tournament-tags")>(), getTags: vi.fn(),
}));
vi.mock("@/features/tournament/staff/api/tournament-tags", () => ({
  getStaffSelection: vi.fn(), saveStaffSelection: vi.fn(), saveTag: vi.fn(), deleteTag: vi.fn(),
}));
const tag = { id: 3, tournament_id: 42, name: "Mystai", eligibility_description: "Primeira competição" };
const props = { userId: "owner", tournamentId: 42 };
beforeEach(() => { vi.mocked(getTags).mockResolvedValue([tag]); vi.mocked(getStaffSelection).mockResolvedValue([]); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("explains a deletion conflict and keeps the tag visible", async () => {
  vi.mocked(deleteTag).mockRejectedValue(new TagRequestError(409));
  renderWithQuery(<StaffTagConfiguration {...props} />);
  await screen.findByText("Mystai");
  fireEvent.click(screen.getByRole("button", { name: "Excluir tag" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar exclusão" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("em uso");
  expect(screen.getByText("Mystai")).toBeInTheDocument();
  expect(saveTag).not.toHaveBeenCalled();
});

it("saves a staff tag change through the staff endpoint", async () => {
  vi.mocked(saveStaffSelection).mockResolvedValue([tag]);
  renderWithQuery(<StaffRegistrationTags {...props} number="T42-1" />);
  fireEvent.click(await screen.findByRole("button", { name: "Alterar tags" }));
  fireEvent.click(await screen.findByRole("checkbox", { name: /Mystai Primeira competição/ }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar tags" }));
  await waitFor(() => expect(saveStaffSelection).toHaveBeenCalledWith("owner", 42, "T42-1", [3]));
  expect(await screen.findByText("Tags salvas.")).toBeInTheDocument();
});

it("shows saved tags outside the editor and discards cancelled changes", async () => {
  renderWithQuery(<StaffRegistrationTags {...props} number="T42-1" />);
  fireEvent.click(await screen.findByRole("button", { name: "Alterar tags" }));
  expect(screen.getByRole("dialog", { name: "Alterar tags" })).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox", { name: /Mystai/ }));
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(saveStaffSelection).not.toHaveBeenCalled();
  expect(screen.getByText("Sem tags")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Alterar tags" }));
  expect(screen.getByRole("checkbox", { name: /Mystai/ })).not.toBeChecked();
});
