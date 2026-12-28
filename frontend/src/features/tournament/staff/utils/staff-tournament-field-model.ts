import { tournamentDateInputValue } from "@/features/tournament/staff/utils/staff-tournament-dates";
import type {
  StaffTournamentAdministrativeField,
  StaffTournamentFieldValues,
} from "@/features/tournament/staff/types/staff-tournament-fields";
import type { StaffTournament } from "@/features/tournament/api/schemas";

export const staffTournamentAdministrativeFields: StaffTournamentAdministrativeField[] = [
  { key: "name", payloadKey: "name", labelKey: "name", required: true, wide: true, maxLength: 200 },
  { key: "slug", payloadKey: "slug", labelKey: "slug", maxLength: 100 },
  { key: "description", payloadKey: "description", labelKey: "description", multiline: true, wide: true },
  { key: "startsOn", payloadKey: "starts_at", labelKey: "startsAt", type: "date", required: true },
  { key: "endsOn", payloadKey: "ends_at", labelKey: "endsAt", type: "date", minFrom: "startsOn" },
  { key: "location", payloadKey: "location", labelKey: "location", maxLength: 300 },
  { key: "schedule", payloadKey: "schedule", labelKey: "schedule", multiline: true, wide: true },
  { key: "competitorCapacity", payloadKey: "competitor_capacity", labelKey: "competitorCapacityField", type: "number" },
  { key: "paymentDueOn", payloadKey: "payment_due_at", labelKey: "paymentDeadline", type: "date" },
  { key: "registrationOpensOn", payloadKey: "registration_opens_on", labelKey: "registrationOpensOn", type: "date" },
  { key: "registrationClosesOn", payloadKey: "registration_closes_on", labelKey: "registrationClosesOn", type: "date", minFrom: "registrationOpensOn" },
  { key: "pixKey", payloadKey: "pix_key", labelKey: "pixKey", maxLength: 512 },
  { key: "equipmentRequirements", payloadKey: "equipment_requirements", labelKey: "requiredEquipment", multiline: true, wide: true },
];

export const emptyStaffTournamentFieldValues: StaffTournamentFieldValues = {
  name: "",
  slug: "",
  description: "",
  startsOn: "",
  endsOn: "",
  location: "",
  schedule: "",
  competitorCapacity: "",
  paymentDueOn: "",
  registrationOpensOn: "",
  registrationClosesOn: "",
  pixKey: "",
  equipmentRequirements: "",
  isInternal: false,
  isRegistrationClosed: false,
  refundsAllowed: false,
};

function textValue(value: unknown) {
  return value == null ? "" : String(value);
}

export function staffTournamentFieldValuesFromEvent(event: StaffTournament): StaffTournamentFieldValues {
  return {
    name: textValue(event.name),
    slug: textValue(event.slug),
    description: textValue(event.description),
    startsOn: event.starts_at ? tournamentDateInputValue(String(event.starts_at)) : "",
    endsOn: event.ends_at ? tournamentDateInputValue(String(event.ends_at)) : "",
    location: textValue(event.location),
    schedule: textValue(event.schedule),
    competitorCapacity: textValue(event.bracket_settings?.disciplines.length === 1 ? event.bracket_settings.disciplines[0].competitor_capacity : null),
    paymentDueOn: event.payment_due_at ? tournamentDateInputValue(String(event.payment_due_at)) : "",
    registrationOpensOn: textValue(event.registration_opens_on),
    registrationClosesOn: textValue(event.registration_closes_on),
    pixKey: textValue(event.pix_key),
    equipmentRequirements: textValue(event.equipment_requirements),
    isInternal: Boolean(event.is_internal),
    isRegistrationClosed: Boolean(event.is_registration_closed),
    refundsAllowed: Boolean(event.refunds_allowed),
  };
}
