import type { TFunction } from "i18next";
import { StaffTournamentError } from "@/features/tournament/staff/api/staff-tournaments";
import {
  staffTournamentAdministrativeFields,
} from "@/features/tournament/staff/utils/staff-tournament-field-model";
import type {
  StaffTournamentFieldLabelKey,
  StaffTournamentFieldValues,
} from "@/features/tournament/staff/types/staff-tournament-fields";
import {
  isTournamentTimestampField,
  tournamentInstantFromDateInput,
} from "@/features/tournament/staff/utils/staff-tournament-dates";
import type { StaffTournament } from "@/features/tournament/api/schemas";

export function saveErrorMessage(error: unknown, t: TFunction<"staffTournament">): string {
  const generic = t("couldNotSaveTournament");
  if (!(error instanceof StaffTournamentError)) return generic;
  if (error.status === 401 || error.status === 403)
    return t("accessDeniedStaff");
  if (error.status === 404 || (error.status === 409 && ["Product is inactive", "Product already offered"].includes(String(error.detail))) || (error.status === 422 && error.detail === "Duplicate product"))
    return t("selectedProductUnavailable");
  if (error.status === 409) {
    if (error.code === "TOURNAMENT_FINISHED") return t("tournamentFinished");
    if (error.detail === "Refunds require a cancellation policy") return t("publishCancellationPolicyBeforeRefunds");
    if (error.detail === "Tournament slug already exists")
      return t("slugInUse");
    if (error.detail === "Capacity cannot be below the active roster") return t("capacityBelowRoster");
    if (error.detail === "Capacity cannot be below confirmed participation")
      return t("capacityBelowConfirmed");
    return t("tournamentConflict");
  }
  if (error.status !== 422) return generic;
  if (error.detail === "Select at least one discipline.") return t("selectAtLeastOneDiscipline");
  // Schema errors arrive as a list. A rule checked against stored values arrives as text.
  const details: unknown[] = typeof error.detail === "string" ? [{ msg: error.detail }] : Array.isArray(error.detail) ? error.detail : [];
  if (details.length) {
    const validationMessages: [string, StaffTournamentFieldLabelKey | "chooseSwissAndRoundRobin" | "onlyCleanScoring" | "selectControlPoints" | "endDateBeforeStart" | "registrationCloseBeforeOpen"][] = [
      ["unsupported_bracket_format", "chooseSwissAndRoundRobin"],
      ["unsupported_scoring_method", "onlyCleanScoring"],
      ["unsupported_control_points", "selectControlPoints"],
      ["ends_at must not precede starts_at", "endDateBeforeStart"],
      ["registration_closes_on must not precede registration_opens_on", "registrationCloseBeforeOpen"],
    ];
    for (const item of details) {
      if (!item || typeof item !== "object") continue;
      const type = "type" in item && typeof item.type === "string" ? item.type : "";
      const text = "msg" in item && typeof item.msg === "string" ? item.msg : "";
      const message = validationMessages.find(([detail]) => type === detail || text.includes(detail));
      if (message) return t(message[1]);
    }
    if (typeof error.detail === "string") return generic;
    const names = details.flatMap((item: unknown) => {
      if (!item || typeof item !== "object" || !("loc" in item) || !Array.isArray(item.loc)) return [];
      const location: unknown[] = item.loc;
      const field = staffTournamentAdministrativeFields.find(entry => entry.payloadKey === location[location.length - 1]);
      if (field?.payloadKey === "slug") return [t("slugHint")];
      return field ? [t(field.labelKey)] : [];
    });
    if (names.length) return t("checkTheseFields", { fields: [...new Set(names)].join(", ") });
    return t("checkFieldsAndDateOrder");
  }
  return generic;
}

export function tournamentPayloadFromFields(
  values: StaffTournamentFieldValues,
  originalValues: StaffTournamentFieldValues,
  event: StaffTournament,
) {
  const payload: Record<string, unknown> = {
    is_internal: values.isInternal,
    is_registration_closed: values.isRegistrationClosed,
    refunds_allowed: values.refundsAllowed,
  };
  for (const field of staffTournamentAdministrativeFields) {
    if (field.key === "competitorCapacity") continue;
    const value = values[field.key].trim();
    payload[field.payloadKey] = !value
      ? null
      : isTournamentTimestampField(field.payloadKey)
        ? value === originalValues[field.key]
          ? event[field.payloadKey]
          : tournamentInstantFromDateInput(value, field.payloadKey)
        : value;
  }
  return payload;
}
