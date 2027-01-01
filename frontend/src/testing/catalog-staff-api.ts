const registration = {
  registration_number: "T1-000001-1", full_name: "Atleta de exemplo", social_name: null,
  registration_status: "waitlist", parental_consent_required: false, tags: [],
  product_name: "Inscrição de exemplo", payment_status: "confirmed", consumes_capacity: true,
};

export async function apiFetch(path: string, init: RequestInit = {}, options?: { expectedAccountId?: string }): Promise<Response> {
  if (init.method && init.method !== "GET") return Response.json({ detail: "Catalog actions are disabled" }, { status: 403 });
  if (options?.expectedAccountId === "catalog-error") return Response.json({ detail: "Synthetic error" }, { status: 503 });
  const empty = options?.expectedAccountId === "catalog-empty";
  if (path.startsWith("/staff/tournaments/payment-reviews?")) {
    const filter = new URLSearchParams(path.split("?")[1]).get("registration_number");
    const noMatch = empty || !!filter && filter !== registration.registration_number;
    return Response.json({ items: noMatch ? [] : [{ registration_number: registration.registration_number, tournament_id: 1, tournament_name: "Torneio de exemplo", full_name: registration.full_name, document_id: 1, submitted_at: "2027-01-01T00:00:00Z" }], total: noMatch ? 0 : 1, limit: 20, offset: 0 });
  }
  if (path.includes("/waitlist")) return Response.json({ disciplines: [{ id: 1, discipline: "longsword", capacity: 10, occupied: 4 }], registrations: empty ? [] : [registration] });
  if (path.includes("/upgrade-requests")) return Response.json({ items: empty ? [] : [{ id: 1, tournament_id: 1, tournament_name: "Torneio de exemplo", registration_number: registration.registration_number, full_name: registration.full_name, product_name: "Inscrição de exemplo", quoted_amount: "120.00", created_at: "2027-01-01T00:00:00Z" }], total: empty ? 0 : 1, limit: 20, offset: 0 });
  if (path.includes("/refunds")) return Response.json({ items: empty ? [] : [{ id: 1, tournament_id: 1, tournament_name: "Torneio de exemplo", registration_number: registration.registration_number, full_name: registration.full_name, amount_owed: "120.00", refund_status: "awaiting_refund", due_on: "2027-01-15", obligated_at: "2027-01-01T00:00:00Z", completed_at: null }], total: empty ? 0 : 1, limit: 20, offset: 0 });
  return Response.json({ detail: "Unconfigured catalog request" }, { status: 404 });
}
export function setApiUnauthorizedHandler() {}
