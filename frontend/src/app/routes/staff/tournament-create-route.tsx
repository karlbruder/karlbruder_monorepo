import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { routes } from "@/routes";

import { TournamentCreateForm } from "@/features/tournament/staff/components/tournament-create-form";
import type { TournamentDraft } from "@/features/tournament/staff/types/tournament-draft";
import { useActiveVisit } from "@/hooks/use-active-visit";
import { createStaffTournament } from "@/features/tournament/staff/api/create-staff-tournament";
import { useStaffProducts } from "@/features/tournament/staff/hooks/use-staff-products";
import { TournamentProductSelection } from "@/features/tournament/staff/components/tournament-product-selection";
import "@/features/tournament/staff/components/staff-bracket-settings.css";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { captureSessionScope } from "@/lib/session-scope";
import type { OfferingSelection } from "@/features/tournament/api/schemas";

export default function TournamentCreateRoute() {
  const { t } = useTranslation("bracket");
  const { t: tCommon } = useTranslation("common");
  const { t: tStaffNavigation } = useTranslation("staffNavigation");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session, authReady } = useAuthSession();
  const isActiveVisit = useActiveVisit();

  const [partialSave, setPartialSave] = useState<number | null>(null);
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

    const scope = captureSessionScope();
    const result = await createStaffTournament(session.user.id, draft, selection);
    if (scope.isCurrent()) {
      void queryClient.invalidateQueries({ queryKey: ["staff-tournaments"] });
      void queryClient.invalidateQueries({ queryKey: ["catalog-tournaments"] });
      void queryClient.invalidateQueries({ queryKey: ["tournaments"] });
    }
    if (!scope.isCurrent() || !isActiveVisit()) return;
    if (result.documentsFailed) {
      setPartialSave(result.tournamentId);
      return;
    }
    navigate(routes.staffTournamentHref(result.tournamentId));
  }

  if (!authReady) {
    return <p>{tCommon("loading")}</p>;
  }

  if (!admin) {
    return <p>{tCommon("accessDenied")}</p>;
  }

  return (
    <section>
      <Link to={routes.staffTournaments}>← {tStaffNavigation("tournaments")}</Link>

      {partialSave === null ? (
        <TournamentCreateForm
          onSubmit={handleCreate}
          onCancel={() => navigate(routes.staffTournaments)}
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
          <Link to={routes.staffTournamentHref(partialSave)}>
            {t("manageTournament")}
          </Link>
        </section>
      )}
    </section>
  );
}
