import type { PenaltyCreate, PenaltyUpdate } from "@/features/brackets/staff/api/schemas";

export type PenaltyActions = {
  create: (body: PenaltyCreate) => Promise<unknown>;
  update: (penaltyId: number, body: PenaltyUpdate) => Promise<unknown>;
  remove: (penaltyId: number) => Promise<unknown>;
};
