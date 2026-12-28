import { captureSessionScope } from "@/lib/session-scope";
import { useId, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useActiveVisit } from "@/hooks/use-active-visit";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import {
  deleteStaffTournament,
  StaffTournamentError,
} from "@/features/tournament/staff/api/staff-tournaments";
import { useStaffTournament } from "@/features/tournament/staff/hooks/use-staff-tournaments";
import { StaffTournamentForm, STAFF_TOURNAMENT_SAVE_SLOT_ID } from "@/features/tournament/staff/components/staff-tournament-form";
import { TournamentProducts } from "@/features/tournament/staff/components/tournament-products";
import { StaffTournamentDocuments } from "@/features/tournament/staff/components/staff-tournament-documents";
import { StaffTournamentCover } from "@/features/tournament/staff/components/staff-tournament-cover";
import { StaffTagConfiguration } from "@/features/tournament/staff/components/staff-tag-configuration";
import { addProductPrice, deactivateProduct, editProduct } from "@/features/products/api/staff-catalog";
import { StaffListIcon } from "@/app/routes/staff/staff-list-icon";
import "@/app/routes/staff/staff-tournament-list.css";
import { routes } from "@/routes";

export function StaffTournamentDetailRoute() {
  const { tournamentId = "" } = useParams();
  const { session } = useAuthSession();
  const { t } = useTranslation("staffTournaments");
  const { t: tCommon } = useTranslation("common");
  const { t: tStaffNavigation } = useTranslation("staffNavigation");
  const navigate = useNavigate();
  const client = useQueryClient();
  const isActiveVisit = useActiveVisit();
  const visitId = useId();

  const query = useStaffTournament(session!.user.id, tournamentId, visitId);
  const missing =
    query.error instanceof StaffTournamentError && query.error.status === 404;

  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (deleting) return;

    const scope = captureSessionScope();
    setDeleting(true);
    setError("");

    try {
      await deleteStaffTournament(session!.user.id, tournamentId);
      if (!scope.isCurrent()) return;

      client.invalidateQueries({
        queryKey: ["staff-tournament", session!.user.id, tournamentId],
        refetchType: "none"
      });

      await client.invalidateQueries({ queryKey: ["staff-tournaments"] });
      if (scope.isCurrent() && isActiveVisit()) navigate(routes.staffTournaments);
    } catch (caught) {
      if (!scope.isCurrent()) return;

      setError(
        caught instanceof StaffTournamentError && caught.status === 409
          ? t("cannotDeleteWithRegistrations")
          : t("couldNotDelete")
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="st-tournament-detail">
      <Link to={routes.staffTournaments}>← {tStaffNavigation("tournaments")}</Link>

      {query.isLoading && (
        <p role="status">
          {t("loadingTournament")}
        </p>
      )}

      {query.isError && (
        <p role="alert">
          {t("couldNotLoadTournament")}{" "}
          <button onClick={() => query.refetch()}>
            {tCommon("retry")}
          </button>
        </p>
      )}

      {query.data && !missing && (
        <>
          <header className="st-detail-heading">
            <h1>{t("manageTournament")}</h1>
            <p>{query.data.name}</p>
          </header>

          <p>
            <Link
              className="st-manage-matches"
              to={routes.staffTournamentBracketHref(tournamentId)}
            >
              <span className="st-manage-matches-icon">
                <StaffListIcon name="swords" />
              </span>

              <span>{t("manageMatches")}</span>

              <StaffListIcon name="arrow" />
            </Link>
          </p>

          <p className="st-operations-links">
            <Link to={routes.staffTournamentAthletesHref(tournamentId)}>
              {t("manageAthletes")}
            </Link>
            <Link to={routes.staffTournamentMessagingHref(tournamentId)}>
              {t("messaging")}
            </Link>
            <Link to={routes.staffTournamentWaitlistHref(tournamentId)}>
              {t("waitlist")}
            </Link>
            <Link to={routes.staffPaymentReviews}>
              {t("paymentReview")}
            </Link>
          </p>

          <StaffTournamentForm
            key={query.data.id}
            userId={session!.user.id}
            event={query.data}
            saveSlotId={STAFF_TOURNAMENT_SAVE_SLOT_ID}
            onSaved={() => {
              void client.invalidateQueries({ queryKey: ["catalog-tournaments"] });
              void client.invalidateQueries({ queryKey: ["tournaments"] });
              client.invalidateQueries({ queryKey: ["staff-tournaments"] });
              client.invalidateQueries({
                queryKey: ["staff-tournament", session!.user.id, tournamentId],
                refetchType: "none"
              });
            }}
          />

          <StaffTournamentCover
            key={`cover-${query.data.id}`}
            userId={session!.user.id}
            tournamentId={query.data.id}
            fileName={typeof query.data.cover_file_name === "string" ? query.data.cover_file_name : null}
          />

          <StaffTournamentDocuments
            key={`policies-${query.data.id}`}
            userId={session!.user.id}
            tournamentId={query.data.id}
          />


          <TournamentProducts
            userId={session!.user.id}
            tournamentId={tournamentId}
            catalogActions={{
              editProduct: (productId, details) => editProduct(session!.user.id, productId, details),
              addProductPrice: (productId, amount) => addProductPrice(session!.user.id, productId, amount),
              deactivateProduct: (productId) => deactivateProduct(session!.user.id, productId),
            }}
          />
          <StaffTagConfiguration
            userId={session!.user.id}
            tournamentId={tournamentId}
          />


          <div className="review-card staff-delete-panel">
            {!confirming ? (
              <button
                className="staff-danger-button"
                onClick={() => setConfirming(true)}
              >
                {t("deleteTournament")}
              </button>
            ) : (
              <div>
                <p>
                  {t("deleteConfirmation")}
                </p>
                <button
                  className="staff-danger-button"
                  disabled={deleting}
                  onClick={remove}
                >
                  {t("confirmDeletion")}
                </button>
                {" "}
                <button
                  disabled={deleting}
                  onClick={() => setConfirming(false)}
                >
                  {tCommon("cancel")}
                </button>
              </div>
            )}
          </div>

          {error && <p role="alert">{error}</p>}

          <div id={STAFF_TOURNAMENT_SAVE_SLOT_ID} className="staff-tournament-save-slot" />
        </>
      )}
    </section>
  );
}
