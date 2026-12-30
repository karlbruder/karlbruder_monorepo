import { PageHeader } from "@/components/page-header";
import { HeaderIcon } from "@/components/header-icon";
import { TournamentSettingsSection } from "@/features/tournament/staff/components/tournament-settings-section";
import { captureSessionScope } from "@/lib/session-scope";
import { useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { useActiveVisit } from "@/hooks/use-active-visit";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import {
  deleteStaffTournament,
  saveStaffTournament,
  StaffTournamentError,
} from "@/features/tournament/staff/api/staff-tournaments";
import { useStaffTournament } from "@/features/tournament/staff/hooks/use-staff-tournaments";
import { StaffTournamentForm, STAFF_TOURNAMENT_SAVE_SLOT_ID } from "@/features/tournament/staff/components/staff-tournament-form";
import { TournamentProducts } from "@/features/tournament/staff/components/tournament-products";
import { StaffTournamentDocuments } from "@/features/tournament/staff/components/staff-tournament-documents";
import { StaffTournamentCover } from "@/features/tournament/staff/components/staff-tournament-cover";
import { StaffTagConfiguration } from "@/features/tournament/staff/components/staff-tag-configuration";
import { addProductPrice, deactivateProduct, editProduct } from "@/features/products/api/staff-catalog";
import "@/app/routes/staff/staff-tournament-detail.css";
import { routes } from "@/routes";
import { tournamentLocalCalendarDate } from "@/features/tournament/utils/tournament-local-calendar-date";

export function StaffTournamentDetailRoute() {
  const { tournamentId = "" } = useParams();
  const { session } = useAuthSession();
  const { t } = useTranslation("staffTournaments");
  const { t: tCommon } = useTranslation("common");
  const { t: tSettings } = useTranslation("staffTournament");
  const { t: tRegistration } = useTranslation("registration");
  const { t: tNavigation } = useTranslation("navigation");
  const navigate = useNavigate();
  const client = useQueryClient();
  const isActiveVisit = useActiveVisit();
  const visitId = useId();
  const settingsPage = useRef<HTMLElement>(null);

  const query = useStaffTournament(session!.user.id, tournamentId, visitId);
  const missing =
    query.error instanceof StaffTournamentError && query.error.status === 404;

  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(false);

  async function startTournament() {
    if (starting) return;
    const scope = captureSessionScope();
    setStarting(true);
    setStartError(false);
    try {
      await saveStaffTournament(session!.user.id, { starts_at: new Date().toISOString() }, tournamentId);
      if (!scope.isCurrent()) return;
      await Promise.all([
        client.invalidateQueries({ queryKey: ["staff-tournament", session!.user.id, tournamentId] }),
        client.invalidateQueries({ queryKey: ["tournaments"] }),
        client.invalidateQueries({ queryKey: ["catalog-tournaments"] }),
      ]);
    } catch {
      if (scope.isCurrent()) setStartError(true);
    } finally {
      if (scope.isCurrent()) setStarting(false);
    }
  }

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
    <section className="st-tournament-detail" ref={settingsPage}>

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
          <PageHeader eyebrow={t("administration")} title={query.data.name}><p>{tNavigation("settings")}</p></PageHeader>

          {query.data.is_internal && tournamentLocalCalendarDate(new Date(query.data.starts_at)) > tournamentLocalCalendarDate(new Date()) && (
            <div className="tournament-settings-toolbar">
              <span>{t("startTournamentChangesDate")}</span>
              <button type="button" disabled={starting} onClick={() => void startTournament()}>{t(starting ? "startingTournament" : "startTournament")}</button>
              {startError && <p role="alert">{t("couldNotStartTournament")}</p>}
            </div>
          )}

          <div className="tournament-settings-toolbar" role="group" aria-label={t("settingsSections")}>
            <span>{t("settingsSections")}</span>
            <div>
              <button type="button" onClick={() => settingsPage.current?.querySelectorAll<HTMLDetailsElement>(".tournament-settings-section").forEach(section => { section.open = true; })}>
                <HeaderIcon name="expand" /> {t("expandSections")}
              </button>
              <button type="button" onClick={() => settingsPage.current?.querySelectorAll<HTMLDetailsElement>(".tournament-settings-section").forEach(section => { section.open = false; })}>
                <HeaderIcon name="collapse" /> {t("collapseSections")}
              </button>
            </div>
          </div>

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

          <TournamentSettingsSection title={tSettings("tournamentCover")} icon="overview">
          <StaffTournamentCover
            key={`cover-${query.data.id}`}
            userId={session!.user.id}
            tournamentId={query.data.id}
            fileName={typeof query.data.cover_file_name === "string" ? query.data.cover_file_name : null}
          />

          </TournamentSettingsSection>

          <TournamentSettingsSection title={tCommon("tournamentDocuments")} icon="documents">
          <StaffTournamentDocuments
            key={`policies-${query.data.id}`}
            userId={session!.user.id}
            tournamentId={query.data.id}
          />


          </TournamentSettingsSection>

          <TournamentSettingsSection title={tSettings("registrationProducts")} icon="products">
          <TournamentProducts
            userId={session!.user.id}
            tournamentId={tournamentId}
            catalogActions={{
              editProduct: (productId, details) => editProduct(session!.user.id, productId, details),
              addProductPrice: (productId, amount) => addProductPrice(session!.user.id, productId, amount),
              deactivateProduct: (productId) => deactivateProduct(session!.user.id, productId),
            }}
          />
          </TournamentSettingsSection>

          <TournamentSettingsSection title={tRegistration("tournamentTags")} icon="registrations">
          <StaffTagConfiguration
            userId={session!.user.id}
            tournamentId={tournamentId}
          />


          </TournamentSettingsSection>

          <section className="review-card staff-delete-panel" aria-labelledby="tournament-danger-title">
            <div className="staff-danger-intro">
              <h2 id="tournament-danger-title">{t("dangerZone")}</h2>
              <p>{t("dangerZoneHelp")}</p>
            </div>
            {!confirming ? (
              <button
                className="staff-danger-button"
                onClick={() => setConfirming(true)}
              >
                <HeaderIcon name="trash" /> {t("deleteTournament")}
              </button>
            ) : (
              <div className="staff-danger-confirmation">
                <p>
                  {t("deleteConfirmation")}
                </p>
                <div className="staff-danger-actions">
                <button
                  className="staff-danger-button"
                  disabled={deleting}
                  onClick={remove}
                >
                  <HeaderIcon name="trash" /> {t("confirmDeletion")}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirming(false)}
                >
                  {tCommon("cancel")}
                </button>
                </div>
              </div>
            )}
          </section>

          {error && <p role="alert">{error}</p>}

          <div id={STAFF_TOURNAMENT_SAVE_SLOT_ID} className="staff-tournament-save-slot" />
        </>
      )}
    </section>
  );
}
