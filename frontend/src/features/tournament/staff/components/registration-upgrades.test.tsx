import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setTestLanguage } from "@/testing/set-test-language";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactElement } from "react";
import { renderWithQuery } from "@/testing/render-with-query";
import { StaffRegistrationUpgrades } from "@/features/tournament/staff/components/staff-registration-upgrades";
import { StaffRegistrationPayments } from "@/features/tournament/staff/components/staff-registration-payments";
import { RegistrationUpgrades } from "@/features/tournament/components/registration-upgrades";
import { applyUpgrade } from "@/features/tournament/staff/api/registration-upgrades";
import { createUpgradeRequest, getUpgradeRequests, getUpgradeTargets } from "@/features/tournament/api/registration-upgrades";
import type { OwnerRegistration } from "@/features/tournament/api/schemas";
function render(ui: ReactElement) { return renderWithQuery(<MemoryRouter>{ui}</MemoryRouter>); }

vi.mock("@/features/tournament/hooks/use-tournament-registration-payment", () => ({ useTournamentRegistrationPayment: () => ({ data: { amount_received: "50.00" } }) }));
vi.mock("@/features/tournament/staff/hooks/use-payment-reviews", () => ({ usePaymentReview: () => ({ data: { documents: [{ id: 1, document_type: "payment_proof", original_file_name: "paid.pdf" }], reviews: [{ document_id: 1, decision: "approved" }] } }) }));
vi.mock("@/features/tournament/api/registration-upgrades", () => ({ getUpgradeTargets: vi.fn(), getUpgradeRequests: vi.fn(), createUpgradeRequest: vi.fn() }));
vi.mock("@/features/tournament/staff/api/registration-upgrades", () => ({ applyUpgrade: vi.fn() }));
const registration: OwnerRegistration = { tournament_id: 1, registration_number: "T1", registration_status: "confirmed", full_name: "Athlete", email: "a@example.test", upgrade_version: 1, verified_amount_received: "50.00", upgrade_history: [{ product_name: "Full", price_amount: "100.00", discount_increment: "50.00", mode: "complimentary", created_at: "2026-12-03" }] };
beforeEach(async () => { await setTestLanguage("en"); vi.mocked(getUpgradeTargets).mockResolvedValue([{ offering_id: 3, name: "Plus", description: "", amount: "200.00" }]); vi.mocked(getUpgradeRequests).mockResolvedValue([{ id: 7, source_version: 1, target_offering_id: 3, product_name: "Plus", quoted_amount: "200.00", status: "pending" }]); vi.mocked(createUpgradeRequest).mockResolvedValue({ id: 7, source_version: 1, target_offering_id: 3, product_name: "Plus", quoted_amount: "200.00", status: "pending" }); vi.mocked(applyUpgrade).mockResolvedValue({}); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it("lets the participant request an eligible upgrade without applying it", async () => {
  render(<RegistrationUpgrades registration={registration} userId="owner" onChanged={() => {}} />);
  fireEvent.change(await screen.findByLabelText("Select a registration type"), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Change" }));
  await waitFor(() => expect(createUpgradeRequest).toHaveBeenCalledWith("owner", 1, "T1", 3, 1));
  expect(applyUpgrade).not.toHaveBeenCalled();
});
it("previews the incremental complimentary discount and submits the staff decision", async () => {
  render(<StaffRegistrationUpgrades registration={registration} userId="admin" onChanged={async () => {}} />);
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: "Change registration" }));
  expect(screen.getByText("New discount").nextSibling).toHaveTextContent("100.00");
  expect(screen.getByText("Total discount").nextSibling).toHaveTextContent("150.00");
  fireEvent.click(screen.getByLabelText("I checked the participation requirements."));
  fireEvent.click(screen.getByRole("button", { name: "Confirm change" }));
  await waitFor(() => expect(applyUpgrade).toHaveBeenCalledWith("admin", 1, "T1", { target_offering_id: 3, expected_version: 1, mode: "complimentary", expected_price_amount: "200.00", expected_received: "50.00", requirements_checked: true }));
});
it("applies a paid request only after staff confirms eligibility", async () => {
  render(<StaffRegistrationUpgrades registration={{ ...registration, verified_amount_received: "150.00" }} userId="admin" onChanged={async () => {}} />);
  fireEvent.click(await screen.findByRole("button", { name: "Review paid request" }));
  expect(screen.getByRole("button", { name: "Apply request" })).toBeDisabled();
  fireEvent.click(screen.getByLabelText("I checked the participation requirements."));
  fireEvent.click(screen.getByRole("button", { name: "Apply request" }));
  await waitFor(() => expect(applyUpgrade).toHaveBeenCalledWith("admin", 1, "T1", { target_offering_id: 3, expected_version: 1, mode: "paid", request_id: 7, requirements_checked: true }));
});
it("keeps the selection and offers refresh when a decision becomes stale", async () => {
  vi.mocked(applyUpgrade).mockRejectedValueOnce(new Error("http-409"));
  render(<StaffRegistrationUpgrades registration={{ ...registration, verified_amount_received: "150.00" }} userId="admin" onChanged={async () => {}} />);
  fireEvent.click(await screen.findByRole("button", { name: "Review paid request" }));
  fireEvent.click(screen.getByLabelText("I checked the participation requirements."));
  fireEvent.click(screen.getByRole("button", { name: "Apply request" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("may have changed");
  expect(screen.getByRole("button", { name: "Apply request" })).toBeDisabled();
  expect(screen.getByRole("checkbox")).not.toBeChecked();
  expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
});

it.each(["waitlist", "cancelled"])("shows staff payment proofs for a %s registration without upgrades", async status => {
  const record = { ...registration, registration_status: status, upgrade_history: [] };
  render(<><StaffRegistrationPayments registration={record} userId="admin" /><StaffRegistrationUpgrades registration={record} userId="admin" onChanged={async () => {}} /></>);
  expect((await screen.findByText(/paid.pdf/)).closest("li")).toHaveTextContent("Approved");
  expect(screen.getByRole("button", { name: "Change registration" })).toBeDisabled();
  expect(screen.getByText("Available after the registration is confirmed.")).toBeInTheDocument();
});

it("keeps a paid request pending until verified receipts and prior discounts cover it", async () => {
  render(<StaffRegistrationUpgrades registration={registration} userId="admin" onChanged={async () => {}} />);
  fireEvent.click(await screen.findByRole("button", { name: "Review paid request" }));
  expect(screen.getByText("Remaining to cover").nextSibling).toHaveTextContent("100.00");
  expect(screen.getByText(/Verify another/)).toHaveTextContent("100.00");
  expect(screen.getByRole("link", { name: "Review payment proofs" })).toHaveAttribute("href", "/staff/payment-reviews/T1");
  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.getByRole("button", { name: "Apply request" })).toBeDisabled();
});

it("offers a complimentary upgrade when no paid request is pending", async () => {
  vi.mocked(getUpgradeRequests).mockResolvedValue([]);
  render(<StaffRegistrationUpgrades registration={registration} userId="admin" onChanged={async () => {}} />);
  expect(await screen.findByRole("button", { name: "Change registration" })).toHaveAttribute("aria-haspopup", "dialog");
  expect(screen.queryByRole("button", { name: "Review paid request" })).not.toBeInTheDocument();
});

it("opens a dialog and discards the acknowledgement when cancelled", async () => {
  render(<StaffRegistrationUpgrades registration={registration} userId="admin" onChanged={async () => {}} />);
  fireEvent.click(await screen.findByRole("button", { name: "Change registration" }));
  expect(screen.getByRole("dialog", { name: "Change registration" })).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(applyUpgrade).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Change registration" }));
  expect(screen.getByRole("checkbox")).not.toBeChecked();
});

it("keeps the registration action visible with a reason when no destination is eligible", async () => {
  vi.mocked(getUpgradeTargets).mockResolvedValue([]);
  vi.mocked(getUpgradeRequests).mockResolvedValue([]);
  render(<StaffRegistrationUpgrades registration={registration} userId="admin" onChanged={async () => {}} />);
  expect(await screen.findByRole("button", { name: "Change registration" })).toBeDisabled();
  expect(screen.getByText("No registration changes are available.")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
