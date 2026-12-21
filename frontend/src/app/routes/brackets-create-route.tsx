import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import { TournamentCreateForm } from "@/features/tournament/components/tournament-create-form";
import type { TournamentDraft } from "@/features/tournament/types/tournament-draft";
import { useActiveVisit } from "@/hooks/use-active-visit";
import {
  tournamentInstantFromDateInput,
} from "@/features/tournament/utils/staff-tournament-dates";

import {
  StaffTournamentError,
  saveStaffTournament,
  publishTournamentFile,
  publishTournamentCover,
} from "@/features/tournament/api/staff-tournaments";
import {
  normalizedDraft,
  validProductDraft,
  type OfferingSelection,
} from "@/features/tournament/api/staff-products";
import { useStaffProducts } from "@/features/tournament/hooks/use-staff-products";
import { TournamentProductSelection } from "@/features/tournament/components/tournament-product-selection";
import { saveTag } from "@/features/tournament/api/tournament-tags";
import "@/features/tournament/components/staff-bracket-settings.css";

import { useAuthSession } from
  "@/features/auth/hooks/use-auth-session";

import { captureSessionScope } from
  "@/lib/session-scope";

import {
  isScoringSupported,
} from "@/features/brackets/components/scoring-settings";

// import { ApplicationFooter } from
//   "@/components/application-footer";

export default function BracketsCreateRoute() {
  const { t } = useTranslation("competition");
  const { t: tCommon } = useTranslation("common");
  const { t: tStaffNavigation } = useTranslation("staffNavigation");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session, authReady } = useAuthSession();
  const isActiveVisit = useActiveVisit();

  const [partialSave, setPartialSave] =
    useState<number | null>(null);
  const [selection, setSelection] = useState<OfferingSelection>({
    existing_product_ids: [],
    new_products: [],
  });
  const products = useStaffProducts(session?.user.id ?? "", undefined, Boolean(session));

  const admin =
    authReady &&
    session?.user.app_metadata?.karlbruder_role === "admin";


  async function handleCreate(draft: TournamentDraft) {
    if (!session || !admin) {
      throw new Error("access_denied");
    }

    if (!isScoringSupported(draft.scoring)) {
      throw new Error("unsupported_scoring_method");
    }

    if (selection.new_products.some(product => !validProductDraft(product))) {
      throw new Error("invalid_products");
    }

    const userId = session.user.id;
    const scope = captureSessionScope();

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

    const tournamentPayload = {
      name: draft.name,
      slug: draft.slug || null,
      description: draft.description || null,
      starts_at: tournamentInstantFromDateInput(draft.starts_on, "starts_at"),
      ends_at: draft.ends_on ? tournamentInstantFromDateInput(draft.ends_on, "ends_at") : null,
      location: draft.location || null,
      schedule: draft.schedule || null,
      competitor_capacity: draft.competitor_capacity,
      payment_due_at: draft.payment_due_on ? tournamentInstantFromDateInput(draft.payment_due_on, "payment_due_at") : null,
      pix_key: draft.pix_key || null,
      equipment_requirements: draft.equipment_requirements || null,
      is_internal: draft.is_internal,
      is_registration_closed: draft.is_registration_closed,
      refunds_allowed: false,
      registration_opens_on: draft.registration_opens_on || null,
      registration_closes_on: draft.registration_closes_on || null,
      bracket_settings: {
        modalities: draft.modalities,
        qualification_format: draft.qualification_format,
        finals_format: draft.finals_format,
        scoring: draft.scoring,
        arenas: draft.arenas,
      },
    };

    const tournament = await saveStaffTournament(
      userId,
      {
        ...tournamentPayload,
        existing_product_ids: selection.existing_product_ids,
        new_products: selection.new_products.map(normalizedDraft),
      }
    ).catch((error: unknown) => {
        if (error instanceof StaffTournamentError) {
        if (error.status === 401 || error.status === 403) throw new Error("access_denied");
        if (error.status === 409 && error.detail === "Tournament slug already exists") throw new Error("slug_in_use");
        if (
          error.status === 404
          || (error.status === 409 && ["Product is inactive", "Product already offered", "Duplicate product"].includes(String(error.detail)))
        ) throw new Error("product_unavailable");
        if (Array.isArray(error.detail)) {
          const types = error.detail.flatMap((item: unknown) =>
            item && typeof item === "object" && "type" in item && typeof item.type === "string" ? [item.type] : []);
          const code = types.find((type: string) => ["unsupported_competition_format", "unsupported_scoring_method", "unsupported_control_points"].includes(type));
          if (code) throw new Error(code);
        }
      }
      throw new Error("save_failed");
    });

    scope.throwIfChanged();

    const id = tournament.id;

    try {
        if (draft.cover) {
            await publishTournamentCover(userId, id, draft.cover);
        }
        if (draft.rules) {
            await publishTournamentFile(userId, id, draft.rules, "Regulamento", "rules");
        }
        if (draft.cancellation_policy) {
            await publishTournamentFile(userId, id, draft.cancellation_policy, "Política de cancelamento", "cancellation_policy");
        }
        for (const document of draft.additional_documents) {
            await publishTournamentFile(userId, id, document.file, document.title);
        }
        for (const tag of draft.tags) {
            await saveTag(userId, id, tag);
        }
        if (draft.refunds_allowed) {
            await saveStaffTournament(userId, { ...tournamentPayload, refunds_allowed: true }, String(id));
        }

        scope.throwIfChanged();

        } catch (error) {
        console.error("Erro ao concluir a configuração do torneio:", error);

        if (scope.isCurrent() && isActiveVisit()) {
            setPartialSave(id);
        }

        return;

        } finally {
        if (scope.isCurrent()) {
            void queryClient.invalidateQueries({
            queryKey: ["staff-tournaments"],
            });

            void queryClient.invalidateQueries({
            queryKey: ["brackets-tournaments"],
            });

            void queryClient.invalidateQueries({
            queryKey: ["tournaments"],
            });
        }
    }

    if (scope.isCurrent() && isActiveVisit()) {
      navigate(`/staff/tournaments/${id}`);
    }
  }


  if (!authReady) {
    return <p>{tCommon("loading")}</p>;
  }

  if (!admin) {
    return <p>{tCommon("accessDenied")}</p>;
  }


  return (
    <section>
      <Link to="/staff/tournaments">← {tStaffNavigation("tournaments")}</Link>

      {partialSave === null ? (
        <TournamentCreateForm
          onSubmit={handleCreate}
          onCancel={() => navigate("/staff/tournaments")}
        >
          <section className="staff-bracket-panel" aria-label={t("registrationProducts")}>
            <h2>{t("registrationProducts")}</h2>
            {products.isLoading && (
              <p role="status">{t("loadingProducts")}</p>
            )}
            {products.isError && (
              <p role="alert">
                {t("couldNotLoadProducts")}{" "}
                <button type="button" onClick={() => void products.refetch()}>
                  {t("tryAgain")}
                </button>
              </p>
            )}
            <TournamentProductSelection
              products={products.data ?? []}
              selection={selection}
              onChange={setSelection}
            />
          </section>
        </TournamentCreateForm>
      ) : (
        <section className="review-card staff-bracket-panel">
          <h1>{t("tournamentCreated")}</h1>
          <p>{t("tournamentSavedDocumentsFailed")}</p>
          <p>{t("openAdministrationForDocuments")}</p>
          <Link to={`/staff/tournaments/${partialSave}`}>
            {t("manageTournament")}
          </Link>
        </section>
      )}

    </section>
  );
}
