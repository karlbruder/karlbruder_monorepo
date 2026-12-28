import { useTranslation } from "react-i18next";
import type { User } from "@supabase/supabase-js";
import { RegistrationDetailsForm } from "@/features/tournament/components/registration-details-form";
import { TournamentDocumentButton } from "@/features/tournament/components/tournament-document-button";
import { RegistrationTags } from "@/features/tournament/components/registration-tags";
import { tournamentLocalCalendarDate } from "@/features/tournament/utils/tournament-local-calendar-date";
import { routes } from "@/routes";
import type { OwnerRegistration, Tournament } from "@/features/tournament/api/schemas";

function areTagsClosed(tournament: Tournament) {
  const today = tournamentLocalCalendarDate(new Date());
  return tournament.is_registration_closed || !tournament.registration_opens_on || !tournament.registration_closes_on || today < tournament.registration_opens_on || today > tournament.registration_closes_on;
}

export function RegistrationEdit({ registration, tournament, user, onBack, onSaved }: {
  registration: OwnerRegistration; tournament: Tournament; user: User;
  onBack: () => void; onSaved: () => void;
}) {
  const { t } = useTranslation("registration");
  const { t: tCommon } = useTranslation("common");
  const record = registration as unknown as Record<string, unknown>;
  const tagsClosed = areTagsClosed(tournament);
  return <div className="registration-edit">
    <button type="button" onClick={onBack}>← {t("followRegistration")}</button>
    <h2>{t("myRegistrationDetails")}</h2>
    <p>{t("correctionsKeepOwner")}</p>
    {registration.product_name && <p>{tCommon("registrationType")}: {registration.product_name}</p>}
    <RegistrationDetailsForm registration={registration} tournamentId={tournament.id} userId={user.id} onSaved={onSaved} />
    <RegistrationTags userId={user.id} tournamentId={tournament.id} number={registration.registration_number} closed={tagsClosed} />
    <details className="registration-card"><summary>{t("reviewMyDeclarations")}</summary><p>{t("recordedDeclarationsRemain")}</p><ul>{[
      ["declares_truthful_information", t("truthfulInformation")],
      ["declares_has_required_equipment", tCommon("requiredEquipment")],
      ["declares_physically_fit", t("physicalFitness")],
      ["accepts_rules", tCommon("tournamentRules")],
      ["accepts_data_processing", t("dataProcessing")],
      ["acknowledges_inherent_risks", t("acknowledgmentOfRisks")],
      ["accepts_cancellation_policy", tCommon("cancellationPolicy")],
     ].map(([key, label]) => <li key={key}>{label}: {record[key] ? t("accepted") : t("notAccepted")}</li>)}</ul>
      {([
        ["rules", registration.rules_version_id, t("acceptedTournamentRules")],
        ["cancellation_policy", registration.cancellation_policy_version_id, t("acceptedCancellationPolicy")],
      ] as const).map(([purpose, versionId, label]) => versionId != null && (
        <TournamentDocumentButton key={`${purpose}-${versionId}`} label={label} tournamentId={tournament.id}
          purpose={purpose} versionId={versionId} userId={user.id} />
      ))}
      <p>{t("contactOrganizersAboutDeclarations")}<a href="mailto:suporte@karlbruder.com">suporte@karlbruder.com</a>.</p>
      <p>{t("personalDataRequestsSee")}<a href={routes.privacy}>{tCommon("privacyPolicy")}</a>.</p>
    </details>
  </div>;
}
