const timestampPayloadKeys = new Set(["starts_at", "ends_at", "payment_due_at"]);

export function isTournamentTimestampField(payloadKey: string) {
  return timestampPayloadKeys.has(payloadKey);
}

export function tournamentDateInputValue(instant: string) {
  const date = new Date(instant);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

export function tournamentInstantFromDateInput(date: string, payloadKey: string) {
  const time = payloadKey === "starts_at" ? "00:00:00" : "23:59:59";
  return new Date(`${date}T${time}`).toISOString();
}
