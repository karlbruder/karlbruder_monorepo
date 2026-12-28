import {
  StaffTournamentError,
  publishTournamentCover,
  publishTournamentFile,
  saveStaffTournament,
} from "@/features/tournament/staff/api/staff-tournaments";
import { normalizedDraft, validProductDraft } from "@/features/tournament/staff/api/staff-products";
import { saveTag } from "@/features/tournament/staff/api/tournament-tags";
import type { TournamentDraft } from "@/features/tournament/staff/types/tournament-draft";
import { isScoringSupported } from "@/features/tournament/staff/utils/staff-bracket-scoring";
import { tournamentInstantFromDateInput } from "@/features/tournament/staff/utils/staff-tournament-dates";
import { captureSessionScope } from "@/lib/session-scope";
import type { OfferingSelection } from "@/features/tournament/api/schemas";

export type CreateStaffTournamentResult = {
  tournamentId: number;
  documentsFailed: boolean;
};

function tournamentPayloadFromDraft(draft: TournamentDraft) {
  return {
    name: draft.name,
    slug: draft.slug || null,
    description: draft.description || null,
    starts_at: tournamentInstantFromDateInput(draft.starts_on, "starts_at"),
    ends_at: draft.ends_on ? tournamentInstantFromDateInput(draft.ends_on, "ends_at") : null,
    location: draft.location || null,
    schedule: draft.schedule || null,
    payment_due_at: draft.payment_due_on ? tournamentInstantFromDateInput(draft.payment_due_on, "payment_due_at") : null,
    pix_key: draft.pix_key || null,
    equipment_requirements: draft.equipment_requirements || null,
    is_internal: draft.is_internal,
    is_registration_closed: draft.is_registration_closed,
    refunds_allowed: false,
    registration_opens_on: draft.registration_opens_on || null,
    registration_closes_on: draft.registration_closes_on || null,
    bracket_settings: {
      avoid_club_opponents: draft.avoid_club_opponents,
      avoid_club_judges: draft.avoid_club_judges,
      disciplines: draft.disciplines,
      qualification_format: draft.qualification_format,
      finals_format: draft.finals_format,
      scoring: draft.scoring,
      arenas: draft.arenas,
    },
  };
}

function mapCreateError(error: unknown): never {
  if (error instanceof StaffTournamentError) {
    if (error.status === 401 || error.status === 403) throw new Error("access_denied");
    if (error.status === 409 && error.detail === "Tournament slug already exists") throw new Error("slug_in_use");
    if (
      error.status === 404
      || (error.status === 409 && ["Product is inactive", "Product already offered"].includes(String(error.detail)))
      || (error.status === 422 && error.detail === "Duplicate product")
    ) throw new Error("product_unavailable");
    if (Array.isArray(error.detail)) {
      const types = error.detail.flatMap((item: unknown) =>
        item && typeof item === "object" && "type" in item && typeof item.type === "string" ? [item.type] : []);
      const code = types.find((type: string) => ["unsupported_bracket_format", "unsupported_scoring_method", "unsupported_control_points"].includes(type));
      if (code) throw new Error(code);
    }
  }
  throw new Error("save_failed");
}

export async function createStaffTournament(
  userId: string,
  draft: TournamentDraft,
  selection: OfferingSelection,
): Promise<CreateStaffTournamentResult> {
  if (!isScoringSupported(draft.scoring)) {
    throw new Error("unsupported_scoring_method");
  }
  if (selection.new_products.some(product => !validProductDraft(product))) {
    throw new Error("invalid_products");
  }

  const files = [
    draft.cover,
    draft.rules,
    draft.cancellation_policy,
    ...draft.additional_documents.map(document => document.file),
  ];
  for (const file of files) {
    if (!file) continue;
    if (!file.size || file.size > 10 * 1024 * 1024) {
      throw new Error("invalid_file_size");
    }
    if ([...file.name].length > 255) {
      throw new Error("invalid_file_name");
    }
  }

  const tournamentPayload = tournamentPayloadFromDraft(draft);
  const scope = captureSessionScope();
  const tournament = await saveStaffTournament(userId, {
    ...tournamentPayload,
    existing_product_ids: selection.existing_product_ids,
    new_products: selection.new_products.map(normalizedDraft),
  }).catch(mapCreateError);

  scope.throwIfChanged();
  const tournamentId = tournament.id;

  try {
    if (draft.cover) {
      await publishTournamentCover(userId, tournamentId, draft.cover);
    }
    if (draft.rules) {
      await publishTournamentFile(userId, tournamentId, draft.rules, "Regulamento", "rules");
    }
    if (draft.cancellation_policy) {
      await publishTournamentFile(userId, tournamentId, draft.cancellation_policy, "Política de cancelamento", "cancellation_policy");
    }
    for (const document of draft.additional_documents) {
      await publishTournamentFile(userId, tournamentId, document.file, document.title);
    }
    for (const tag of draft.tags) {
      await saveTag(userId, tournamentId, tag);
    }
    if (draft.refunds_allowed) {
      await saveStaffTournament(userId, { ...tournamentPayload, refunds_allowed: true }, String(tournamentId));
    }
    scope.throwIfChanged();
    return { tournamentId, documentsFailed: false };
  } catch (error) {
    console.error("Erro ao concluir a configuração do torneio:", error);
    return { tournamentId, documentsFailed: true };
  }
}
