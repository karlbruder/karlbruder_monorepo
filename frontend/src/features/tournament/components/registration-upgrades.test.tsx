import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithQuery as render } from "@/testing/render-with-query";
import { RegistrationUpgrades } from "@/features/tournament/components/registration-upgrades";
import { applyUpgrade, createUpgradeRequest, getUpgradeRequests, getUpgradeTargets } from "@/features/tournament/api/registration-upgrades";
import type { OwnerRegistration } from "@/features/tournament/api/tournaments";

vi.mock("@/features/tournament/api/use-tournament-registration-payment", () => ({ useTournamentRegistrationPayment: () => ({ data: { amount_received: "50.00" } }) }));
vi.mock("@/features/tournament/api/payment-reviews", () => ({ getPaymentReview: async () => ({ documents: [{ id: 1, document_type: "payment_proof", original_file_name: "paid.pdf" }], reviews: [{ document_id: 1, decision: "approved" }] }) }));
vi.mock("@/features/tournament/api/registration-upgrades", () => ({ getUpgradeTargets: vi.fn(), getUpgradeRequests: vi.fn(), createUpgradeRequest: vi.fn(), applyUpgrade: vi.fn() }));
const registration: OwnerRegistration = { tournament_id: 1, registration_number: "T1", registration_status: "confirmed", full_name: "Athlete", email: "a@example.test", upgrade_version: 1, verified_amount_received: "50.00", upgrade_history: [{ product_name: "Full", price_amount: "100.00", discount_increment: "50.00", mode: "complimentary", created_at: "2026-12-03" }] };
beforeEach(() => { vi.mocked(getUpgradeTargets).mockResolvedValue([{ offering_id: 3, name: "Plus", description: "", amount: "200.00" }]); vi.mocked(getUpgradeRequests).mockResolvedValue([{ id: 7, source_version: 1, target_offering_id: 3, product_name: "Plus", quoted_amount: "200.00", status: "pending" }]); vi.mocked(createUpgradeRequest).mockResolvedValue({ id: 7, source_version: 1, target_offering_id: 3, product_name: "Plus", quoted_amount: "200.00", status: "pending" }); vi.mocked(applyUpgrade).mockResolvedValue({}); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it("lets the participant request an eligible upgrade without applying it", async () => {
  render(<RegistrationUpgrades registration={registration} userId="owner" language="en" onChanged={() => {}} />);
  fireEvent.change(await screen.findByLabelText("Select an upgrade"), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Request upgrade" }));
  await waitFor(() => expect(createUpgradeRequest).toHaveBeenCalledWith("owner", 1, "T1", 3, 1));
  expect(applyUpgrade).not.toHaveBeenCalled();
});
it("previews the incremental complimentary discount and submits the staff decision", async () => {
  render(<RegistrationUpgrades registration={registration} userId="admin" language="en" staff onChanged={() => {}} />);
  fireEvent.change(await screen.findByLabelText("Upgrade type"), { target: { value: "complimentary" } });
  fireEvent.change(screen.getByLabelText("Select an upgrade"), { target: { value: "3" } });
  expect(screen.getByText("New discount").nextSibling).toHaveTextContent("100.00");
  expect(screen.getByText("Total discount").nextSibling).toHaveTextContent("150.00");
  fireEvent.click(screen.getByLabelText("I checked the participation requirements."));
  fireEvent.click(screen.getByRole("button", { name: "Apply upgrade" }));
  await waitFor(() => expect(applyUpgrade).toHaveBeenCalledWith("admin", 1, "T1", { target_offering_id: 3, expected_version: 1, mode: "complimentary", expected_price_amount: "200.00", expected_received: "50.00", requirements_checked: true }));
});
it("applies a paid request only after staff confirms eligibility", async () => {
  render(<RegistrationUpgrades registration={registration} userId="admin" language="en" staff onChanged={() => {}} />);
  fireEvent.change(await screen.findByLabelText("Select an upgrade"), { target: { value: "7" } });
  expect(screen.getByRole("button", { name: "Apply upgrade" })).toBeDisabled();
  fireEvent.click(screen.getByLabelText("I checked the participation requirements."));
  fireEvent.click(screen.getByRole("button", { name: "Apply upgrade" }));
  await waitFor(() => expect(applyUpgrade).toHaveBeenCalledWith("admin", 1, "T1", { target_offering_id: 3, expected_version: 1, mode: "paid", request_id: 7, requirements_checked: true }));
});
it("keeps the selection and offers refresh when a decision becomes stale", async () => {
  vi.mocked(applyUpgrade).mockRejectedValueOnce(new Error("http-409"));
  render(<RegistrationUpgrades registration={registration} userId="admin" language="en" staff onChanged={() => {}} />);
  const selection = await screen.findByLabelText("Select an upgrade");
  fireEvent.change(selection, { target: { value: "7" } });
  fireEvent.click(screen.getByLabelText("I checked the participation requirements."));
  fireEvent.click(screen.getByRole("button", { name: "Apply upgrade" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("may have changed");
  expect(selection).toHaveValue("7");
  expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
});

it.each(["waitlist", "cancelled"])("shows staff payment proofs for a %s registration without upgrades", async status => {
  render(<RegistrationUpgrades registration={{ ...registration, registration_status: status, upgrade_history: [] }} userId="admin" language="en" staff onChanged={() => {}} />);
  expect(await screen.findByText(/paid.pdf/)).toHaveTextContent("Approved");
  expect(screen.queryByLabelText("Upgrade type")).not.toBeInTheDocument();
});
