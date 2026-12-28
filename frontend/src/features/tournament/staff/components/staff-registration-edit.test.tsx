import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { Session } from "@supabase/supabase-js";
import { renderWithQuery } from "@/testing/render-with-query";
import { StaffRegistrationEdit } from "@/features/tournament/staff/components/staff-registration-edit";
import { i18n } from "@/lib/i18n";
import type { OwnerRegistration, Tournament } from "@/features/tournament/api/schemas";

vi.mock("@/features/tournament/api/tournament-tags", async original => ({ ...await original<typeof import("@/features/tournament/api/tournament-tags")>(), getTags: async () => [] }));
vi.mock("@/features/tournament/staff/api/tournament-tags", async original => ({ ...await original<typeof import("@/features/tournament/staff/api/tournament-tags")>(), getStaffSelection: async () => [] }));
vi.mock("@/lib/supabase-client", () => ({ supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: "token", user: { id: "owner" } } }, error: null })) } } }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const session = { access_token: "token", user: { id: "owner" } } as Session;
const tournament = { id: 42, is_registration_closed: false, registration_opens_on: "2026-01-01", registration_closes_on: "2027-01-01" } as Tournament;
const registration = { registration_number: "T42-1", registration_status: "confirmed", tournament_id: 42, full_name: "Ana", email: "ana@example.test", birth_date: "2000-01-01", identity_document_type: "passport", identity_document_number: "AB123", phone: "123", city: "City", country: "Brasil", hema_experience_description: "2 anos", previous_tournament_count: 0, emergency_contact_name: "Contato", emergency_contact_phone: "456" } as OwnerRegistration;

it("lets staff correct a cancelled registration without owner-only controls", async () => {
  const request = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<{ ok: boolean }>>(async () => ({ ok: true }));
  vi.stubGlobal("fetch", request);
  await i18n.changeLanguage("en");
  renderWithQuery(<StaffRegistrationEdit user={session.user} tournament={tournament} registration={{ ...registration, registration_status: "cancelled" }} onSaved={() => {}} />);
  fireEvent.click(screen.getByText("Edit athlete details"));
  expect(screen.queryByText("Review my declarations")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Full name *"), { target: { value: "Ana Corrected" } });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(request).toHaveBeenCalledOnce());
  expect(JSON.parse(String(request.mock.calls[0][1]?.body)).full_name).toBe("Ana Corrected");
  expect(await screen.findByText("Registration details saved.")).toBeInTheDocument();
});

it.each([true, false])("staff confirms cancellation when refunds allowed is %s", async refundsAllowed => {
  const request = vi.fn(async () => ({ ok: true, status: 204 }));
  vi.stubGlobal("fetch", request);
  const saved = vi.fn();
  await i18n.changeLanguage("en");
  renderWithQuery(<StaffRegistrationEdit user={session.user} tournament={{ ...tournament, refunds_allowed: refundsAllowed }} registration={{ ...registration, parental_consent_required: true }} onSaved={saved} />);
  fireEvent.click(screen.getByRole("button", { name: "Cancel participation" }));
  expect(request).not.toHaveBeenCalled();
  expect(screen.getByText(refundsAllowed ? /verified payment creates a refund obligation/ : /does not allow refunds/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));
  await waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(request).toHaveBeenCalledWith(expect.stringContaining("/registrations/T42-1/cancel"), expect.objectContaining({ method: "POST" }));
  expect(screen.getByText("Registration cancelled.")).toBeInTheDocument();
});

it("shows a cancellation error and permits retry", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 500 })));
  await i18n.changeLanguage("en");
  renderWithQuery(<StaffRegistrationEdit user={session.user} tournament={tournament} registration={registration} onSaved={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Cancel participation" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not cancel");
  expect(screen.getByRole("button", { name: "Confirm cancellation" })).toBeEnabled();
});
