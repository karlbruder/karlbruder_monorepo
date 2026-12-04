vi.mock("@/features/tournament/api/registration-upgrades", () => ({ getUpgradeTargets: async () => [], getUpgradeRequests: async () => [], createUpgradeRequest: vi.fn(), applyUpgrade: vi.fn() }));
vi.mock("@/features/tournament/api/tournament-tags", async (original) => ({ ...await original<typeof import("@/features/tournament/api/tournament-tags")>(), getTags: async () => [], getSelection: async () => [] }));
vi.mock("@/lib/supabase-client", () => ({ supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: "token", user: { id: "owner" } } }, error: null })) } } }));
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { Session } from "@supabase/supabase-js";
import { renderWithQuery as render } from "@/testing/render-with-query";
import type { Tournament } from "@/features/tournament/api/tournaments";
import TournamentRegistrationPanel from "@/features/tournament/components/tournament-registration-panel";

const tournament = { id: 42 } as Tournament;
const session = { access_token: "token", user: { id: "owner" } } as Session;
const registration = { tournament_id: 42, registration_number: "T42-1", registration_status: "confirmed", full_name: "Fixture", email: "fixture@example.test", parental_consent_required: true };
const payment = { registration_number: "T42-1", registration_fee_amount: null, amount_received: "10.00", payment_due_at: null, payment_options: { pix: { pix_key: null } }, latest_payment_proof: null };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("shows the purchased registration option and benefits", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/payment")
    ? { ok: true, json: async () => payment }
    : { ok: true, json: async () => ({ ...registration, product_name: "Inscrição Plena", product_description: "Participação e premiações" }) }));
  render(<TournamentRegistrationPanel tournament={tournament} user={session.user} registrationNumber="T42-1" language="en" />);
  expect(await screen.findByText("Inscrição Plena")).toBeInTheDocument();
  expect(screen.getByText("Participação e premiações")).toBeInTheDocument();
});

it("shows registration and missing consent separately from payment and refreshes after upload", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  let required = true;
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/upload-url")) return { ok: true, status: 200, json: async () => ({ storage_key: "key", upload_url: "https://upload.test", expires_in_seconds: 900, required_headers: {} }) };
    if (url === "https://upload.test") return { ok: true };
    if (url.endsWith("/parental-consent-form") && init?.method === "POST") { required = false; return { ok: true }; }
    if (url.endsWith("/payment")) return { ok: true, json: async () => payment };
    return { ok: true, json: async () => ({ ...registration, parental_consent_required: required }) };
  });
  vi.stubGlobal("fetch", request);
  render(<TournamentRegistrationPanel tournament={tournament} user={session.user} registrationNumber="T42-1" language="en" />);
  const input = await screen.findByLabelText("Signed parental consent form");
  expect(screen.getByText(/signed parental consent form is required/)).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Your registration" })).toBeInTheDocument();
  const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
  const file = new File([bytes], "term.pdf", { type: "application/pdf" });
  Object.defineProperty(file, "arrayBuffer", { value: async () => bytes.buffer });
  fireEvent.change(input, { target: { files: [file] } });
  fireEvent.click(screen.getByRole("button", { name: "Upload form" }));
  await waitFor(() => expect(screen.queryByLabelText("Signed parental consent form")).not.toBeInTheDocument());
  expect(screen.getByText(/Your participation is confirmed/)).toBeInTheDocument();
  expect(request.mock.calls.some(([url, init]) => url.endsWith("/parental-consent-form") && init?.method === "POST")).toBe(true);
});

it("keeps registration status and consent visible when payment loading fails", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/payment") ? { ok: false, status: 503, json: async () => ({}) } : { ok: true, json: async () => registration }));
  render(<TournamentRegistrationPanel tournament={tournament} user={session.user} registrationNumber="T42-1" language="en" />);
  expect(await screen.findByLabelText("Signed parental consent form")).toBeInTheDocument();
  expect(await screen.findByRole("alert")).toHaveTextContent("could not load payment instructions");
});

it("refreshes a waitlisted registration to confirmed without another payment", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  let status = "waitlist";
  vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/payment")
    ? { ok: true, json: async () => payment }
    : { ok: true, json: async () => ({ ...registration, registration_status: status, parental_consent_required: false }) }));
  render(<TournamentRegistrationPanel tournament={tournament} user={session.user} registrationNumber="T42-1" language="en" />);
  await screen.findByText("Waitlist");
  expect(await screen.findByText(/Do not pay again/)).toBeInTheDocument();
  expect(screen.queryByRole("form", { name: "Payment proof" })).not.toBeInTheDocument();
  status = "confirmed";
  fireEvent.click(await screen.findByRole("button", { name: "Refresh status" }));
  await screen.findByText("Confirmed");
  expect(screen.getByText(/Your participation is confirmed/)).toBeInTheDocument();
});

it.each(["awaiting_payment", "awaiting_payment_confirmation"])("suppresses payment actions while an approved %s registration refreshes", async status => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  let registrationRequests = 0;
  let resolveRefresh!: (value: unknown) => void;
  const refresh = new Promise(resolve => { resolveRefresh = resolve; });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/payment")) return { ok: true, json: async () => ({ ...payment, payment_options: { pix: { pix_key: "pix-key" } }, current_review: { document_id: 1, decision: "approved", rejection_reason: null, reviewed_at: "2026-11-05T12:00:00Z" } }) };
    registrationRequests++;
    if (registrationRequests > 1) return refresh;
    return { ok: true, json: async () => ({ ...registration, registration_status: status, parental_consent_required: false }) };
  }));
  render(<TournamentRegistrationPanel tournament={tournament} user={session.user} registrationNumber="T42-1" language="en" />);
  await screen.findByText("Payment confirmed");
  await waitFor(() => expect(registrationRequests).toBe(2));
  expect(screen.queryByText("pix-key")).not.toBeInTheDocument();
  expect(screen.queryByRole("form", { name: "Payment proof" })).not.toBeInTheDocument();
  expect(screen.queryByText(/Complete the Pix transfer|We received your proof/)).not.toBeInTheDocument();
  resolveRefresh({ ok: true, json: async () => ({ ...registration, registration_status: "waitlist", parental_consent_required: false }) });
  expect(await screen.findByText("Waitlist")).toBeInTheDocument();
  expect(screen.getByText(/Do not pay again/)).toBeInTheDocument();
});

it("refreshes registration when retrying a failed payment request", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  let paymentRequests = 0;
  let registrationRequests = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/payment")) {
      paymentRequests++;
      return paymentRequests === 1 ? { ok: false, status: 503, json: async () => ({}) } : { ok: true, json: async () => payment };
    }
    registrationRequests++;
    return { ok: true, json: async () => ({ ...registration, registration_status: registrationRequests > 1 ? "confirmed" : "awaiting_payment", parental_consent_required: false }) };
  }));
  render(<TournamentRegistrationPanel tournament={tournament} user={session.user} registrationNumber="T42-1" language="en" />);
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Confirmed")).toBeInTheDocument();
  await screen.findByRole("heading", { name: "Registration payment" });
  expect(registrationRequests).toBe(2);
});

it("shows a rejected proof and replacement form while the older registration status refreshes", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  let registrationRequests = 0;
  let resolveRefresh!: (value: unknown) => void;
  const refresh = new Promise(resolve => { resolveRefresh = resolve; });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/payment")) return { ok: true, json: async () => ({ ...payment, amount_received: null, latest_payment_proof: { original_file_name: "proof.pdf", submitted_at: "2026-11-05T10:00:00Z", content_type: "application/pdf" }, current_review: { document_id: 1, decision: "rejected", rejection_reason: "Unreadable proof", reviewed_at: "2026-11-05T12:00:00Z" } }) };
    registrationRequests++;
    if (registrationRequests > 1) return refresh;
    return { ok: true, json: async () => ({ ...registration, registration_status: "awaiting_payment_confirmation", parental_consent_required: false }) };
  }));
  render(<TournamentRegistrationPanel tournament={tournament} user={session.user} registrationNumber="T42-1" language="en" />);
  expect(await screen.findByText("Unreadable proof")).toBeInTheDocument();
  expect(screen.getByRole("form", { name: "Payment proof" })).toBeInTheDocument();
  expect(screen.queryByText(/We received your proof/)).not.toBeInTheDocument();
  await waitFor(() => expect(registrationRequests).toBe(2));
  resolveRefresh({ ok: true, json: async () => ({ ...registration, registration_status: "awaiting_payment", parental_consent_required: false }) });
  await screen.findByText("Awaiting payment");
  expect(screen.getByText("Unreadable proof")).toBeInTheDocument();
});

it("keeps confirmed payment visible and permits retry after a temporary status refresh failure", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  let registrationRequests = 0;
  let resolveRefresh!: (value: unknown) => void;
  const refresh = new Promise(resolve => { resolveRefresh = resolve; });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/payment")) return { ok: true, json: async () => ({ ...payment, current_review: { document_id: 1, decision: "approved", rejection_reason: null, reviewed_at: "2026-11-05T12:00:00Z" } }) };
    registrationRequests++;
    if (registrationRequests === 2) return refresh;
    return { ok: true, json: async () => ({ ...registration, registration_status: registrationRequests === 1 ? "awaiting_payment_confirmation" : "confirmed", parental_consent_required: false }) };
  }));
  render(<TournamentRegistrationPanel tournament={tournament} user={session.user} registrationNumber="T42-1" language="en" />);
  await screen.findByText("Payment confirmed");
  await waitFor(() => expect(registrationRequests).toBe(2));
  await act(async () => resolveRefresh({ ok: false, status: 503, json: async () => ({}) }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not refresh your registration");
  expect(screen.getByText("Payment confirmed")).toBeInTheDocument();
  expect(screen.queryByRole("form", { name: "Payment proof" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Confirmed")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it.each([401, 403, 404])("hides cached registration and payment when a refresh returns %s", async status => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  let registrationRequests = 0;
  let resolveRefresh!: (value: unknown) => void;
  const refresh = new Promise(resolve => { resolveRefresh = resolve; });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/payment")) return { ok: true, json: async () => ({ ...payment, current_review: { document_id: 1, decision: "approved", rejection_reason: null, reviewed_at: "2026-11-05T12:00:00Z" } }) };
    registrationRequests++;
    if (registrationRequests > 1) return refresh;
    return { ok: true, json: async () => ({ ...registration, registration_status: "awaiting_payment_confirmation", parental_consent_required: false }) };
  }));
  render(<TournamentRegistrationPanel tournament={tournament} user={session.user} registrationNumber="T42-1" language="en" />);
  await screen.findByText("Payment confirmed");
  await waitFor(() => expect(registrationRequests).toBe(2));
  await act(async () => resolveRefresh({ ok: false, status, json: async () => ({}) }));
  await screen.findByRole("alert");
  expect(screen.queryByText("Payment confirmed")).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Your registration" })).not.toBeInTheDocument();
});

it.each([503, 403])("keeps a successful proof submission distinct from payment approval when the status refresh returns %s", async status => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  let submitted = false;
  let resolveRefresh!: (value: unknown) => void;
  const refresh = new Promise(resolve => { resolveRefresh = resolve; });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/payment")) return { ok: true, json: async () => ({ ...payment, amount_received: null, payment_options: { pix: { pix_key: "pix-key" } }, latest_payment_proof: submitted ? { original_file_name: "proof.pdf", content_type: "application/pdf", submitted_at: "2026-11-05T10:00:00Z" } : null }) };
    if (url.endsWith("/payment-proof/upload-url")) return { ok: true, json: async () => ({ storage_key: "key", upload_url: "https://upload.test", expires_in_seconds: 900, required_headers: {} }) };
    if (url === "https://upload.test") return { ok: true };
    if (url.endsWith("/payment-proof") && init?.method === "POST") {
      submitted = true;
      return { ok: true, json: async () => ({ ...registration, parental_consent_required: undefined, registration_status: "awaiting_payment_confirmation" }) };
    }
    if (submitted) return refresh;
    return { ok: true, json: async () => ({ ...registration, registration_status: "awaiting_payment", parental_consent_required: true }) };
  }));
  render(<TournamentRegistrationPanel tournament={tournament} user={session.user} registrationNumber="T42-1" language="en" />);
  const input = await screen.findByLabelText("Payment proof", { selector: "input" });
  const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
  const file = new File([bytes], "proof.pdf", { type: "application/pdf" });
  Object.defineProperty(file, "arrayBuffer", { value: async () => bytes.buffer });
  fireEvent.change(input, { target: { files: [file] } });
  fireEvent.click(screen.getByRole("button", { name: "Upload payment proof" }));
  expect(await screen.findByText(/We received your proof of payment/)).toBeInTheDocument();
  expect(screen.getByText("Awaiting payment confirmation")).toBeInTheDocument();
  expect(screen.getByLabelText("Signed parental consent form")).toBeInTheDocument();
  expect(screen.queryByText(/Complete the Pix transfer/)).not.toBeInTheDocument();
  expect(screen.queryByText("Payment confirmed")).not.toBeInTheDocument();
  await act(async () => resolveRefresh({ ok: false, status, json: async () => ({}) }));
  await screen.findByRole("alert");
  if (status === 503) {
    expect(screen.getByText(/We received your proof of payment/)).toBeInTheDocument();
    expect(screen.getByLabelText("Signed parental consent form")).toBeInTheDocument();
    expect(screen.queryByText(/Complete the Pix transfer/)).not.toBeInTheDocument();
  } else {
    expect(screen.queryByRole("heading", { name: "Your registration" })).not.toBeInTheDocument();
    expect(screen.queryByText(/We received your proof of payment/)).not.toBeInTheDocument();
  }
});

it.each([
  [null, "No refund recorded for this registration."],
  [{ amount_owed: "123.45", refund_status: "awaiting_refund", due_on: "2026-10-30", completed_at: null }, "Awaiting refund"],
  [{ amount_owed: "123.45", refund_status: "completed", due_on: "2026-10-30", completed_at: "2026-10-23T14:00:00Z" }, "Refund completed"],
])("keeps cancelled participation separate from refund outcome %j", async (refund, label) => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  let cancelled = false;
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/cancel") && init?.method === "POST") {
      cancelled = true;
      return new Response(null, { status: 204 });
    }
    if (url.endsWith("/refunds")) return Response.json({ refund_status: refund?.refund_status ?? null, obligations: refund ? [{ id: 1, ...refund }] : [] });
    if (url.endsWith("/payment")) return Response.json(payment);
    return Response.json({ ...registration, registration_status: cancelled ? "cancelled" : "confirmed" });
  });
  vi.stubGlobal("fetch", request);

  render(<TournamentRegistrationPanel tournament={{ ...tournament, refunds_allowed: true }} user={session.user} registrationNumber="T42-1" language="en" />);
  fireEvent.click(await screen.findByRole("button", { name: "Cancel participation" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep my registration" }));
  expect(cancelled).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Cancel participation" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));

  expect(await screen.findByText(label)).toBeVisible();
  expect(screen.getByText("Cancelled")).toBeVisible();
  expect(screen.queryByLabelText("Signed parental consent form")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Cancel participation" })).not.toBeInTheDocument();
  if (refund) expect(screen.getByText(/123\.45/)).toBeVisible();
  expect(request).toHaveBeenCalledWith("/api/tournaments/42/registrations/T42-1/cancel", expect.objectContaining({
    method: "POST", headers: expect.any(Headers),
  }));
});

it("hides cancellation for a non-refundable tournament and still displays existing refund evidence", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/payment")) return Response.json(payment);
    if (url.endsWith("/refunds")) return Response.json({ refund_status: "completed", obligations: [{ id: 1,
      amount_owed: "10.00", refund_status: "completed", due_on: "2026-10-30", completed_at: "2026-10-23T14:00:00Z",
    }] });
    return Response.json({
      ...registration, registration_number: url.endsWith("T42-2") ? "T42-2" : "T42-1",
      registration_status: url.endsWith("T42-2") ? "cancelled" : "confirmed",
      parental_consent_required: false,
    });
  }));
  const nonRefundable = { ...tournament, refunds_allowed: false };
  const panel = (number: string) => <TournamentRegistrationPanel tournament={nonRefundable} user={session.user} registrationNumber={number} language="en" />;
  const view = render(panel("T42-1"));
  expect(await screen.findByText(/Your participation is confirmed/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Cancel participation" })).not.toBeInTheDocument();
  view.unmount();
  render(panel("T42-2"));
  expect(await screen.findByText("Refund completed")).toBeVisible();
});

it("opens an attached parental form with a fresh authorized download and permits retry after an error", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  const tab = { opener: window, location: { replace: vi.fn() }, close: vi.fn(), closed: false };
  vi.stubGlobal("open", vi.fn(() => tab));
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:term"), revokeObjectURL: vi.fn() }));
  let attempts = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/parental-consent-form")) {
      attempts++;
      return attempts === 1 ? { ok: false, status: 503 } : { ok: true, json: async () => ({ download_url: "https://storage.test/term", content_type: "application/pdf" }) };
    }
    if (url === "https://storage.test/term") return { ok: true, arrayBuffer: async () => new TextEncoder().encode("term").buffer };
    if (url.endsWith("/payment")) return { ok: true, json: async () => payment };
    return { ok: true, json: async () => ({ ...registration, parental_consent_required: false, parental_consent_form_available: true }) };
  }));
  render(<TournamentRegistrationPanel tournament={tournament} user={session.user} registrationNumber="T42-1" language="en" />);
  const open = await screen.findByRole("button", { name: "Open signed parental consent form (opens in a new tab)" });
  fireEvent.click(open);
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not open the form. Try again.");
  expect(tab.close).toHaveBeenCalledOnce();
  fireEvent.click(open);
  await waitFor(() => expect(tab.location.replace).toHaveBeenCalledWith("blob:term"));
  expect(attempts).toBe(2);
});
