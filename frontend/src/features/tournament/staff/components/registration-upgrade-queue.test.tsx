import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setTestLanguage } from "@/testing/set-test-language";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { renderWithQuery } from "@/testing/render-with-query";
import { RegistrationUpgradeQueue } from "@/features/tournament/staff/components/registration-upgrade-queue";
import { listPendingUpgradeRequests } from "@/features/tournament/staff/api/registration-upgrades";

vi.mock("@/features/tournament/staff/api/registration-upgrades", () => ({ listPendingUpgradeRequests: vi.fn() }));
const item = { id: 1, tournament_id: 2, tournament_name: "Tournament", registration_number: "T2-001", full_name: "Athlete", product_name: "Plus", quoted_amount: "200.00", created_at: "2026-12-04T12:00:00Z" };
beforeEach(async () => { await setTestLanguage("en"); vi.mocked(listPendingUpgradeRequests).mockResolvedValue({ items: [item], total: 1, offset: 0, limit: 50 }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function render() { return renderWithQuery(<MemoryRouter><RegistrationUpgradeQueue userId="staff" /></MemoryRouter>); }

it("links each pending request to its tournament registration review", async () => {
  render();
  expect(await screen.findByRole("link", { name: "Review request" })).toHaveAttribute("href", "/staff/tournaments/2/athletes/T2-001");
  expect(screen.getByRole("table")).toHaveTextContent("Athlete");
  expect(screen.getByRole("table")).toHaveTextContent("Plus");
  expect(screen.getByRole("table")).toHaveTextContent("200.00");
});

it("loads the next page and shows the empty result", async () => {
  vi.mocked(listPendingUpgradeRequests).mockResolvedValueOnce({ items: [item], total: 51, offset: 0, limit: 50 }).mockResolvedValue({ items: [], total: 50, offset: 50, limit: 50 });
  render();
  fireEvent.click(await screen.findByRole("button", { name: "Next" }));
  expect(await screen.findByText("No pending requests.")).toBeInTheDocument();
  await waitFor(() => expect(listPendingUpgradeRequests).toHaveBeenLastCalledWith("staff", 50, expect.any(AbortSignal)));
  expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
});

it("allows staff to recover a failed load by refreshing", async () => {
  vi.mocked(listPendingUpgradeRequests).mockRejectedValueOnce(new Error("http-503"));
  render();
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load requests");
  fireEvent.click(screen.getByRole("button", { name: "Refresh queue" }));
  expect(await screen.findByRole("link", { name: "Review request" })).toBeInTheDocument();
});
