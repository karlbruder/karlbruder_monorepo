export type StaffTournamentFieldLabelKey =
  | "name"
  | "slug"
  | "description"
  | "startsAt"
  | "endsAt"
  | "location"
  | "schedule"
  | "competitorCapacityField"
  | "registrationOpensOn"
  | "registrationClosesOn"
  | "paymentDeadline"
  | "pixKey"
  | "requiredEquipment";

export type StaffTournamentFieldValues = {
  name: string;
  slug: string;
  description: string;
  startsOn: string;
  endsOn: string;
  location: string;
  schedule: string;
  competitorCapacity: string;
  paymentDueOn: string;
  registrationOpensOn: string;
  registrationClosesOn: string;
  pixKey: string;
  equipmentRequirements: string;
  isInternal: boolean;
  isRegistrationClosed: boolean;
  refundsAllowed: boolean;
};

export type StaffTournamentAdministrativeField = {
  key: Exclude<keyof StaffTournamentFieldValues, "isInternal" | "isRegistrationClosed" | "refundsAllowed">;
  payloadKey: string;
  labelKey: StaffTournamentFieldLabelKey;
  type?: string;
  required?: boolean;
  multiline?: boolean;
  wide?: boolean;
  maxLength?: number;
  minFrom?: "startsOn" | "registrationOpensOn";
};
