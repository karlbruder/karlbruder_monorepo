import { useTranslation } from "react-i18next";
import { i18n, type TranslationKey, type AppLanguage } from "@/lib/i18n";
import monomachiaMark from "@/features/tournament/assets/monomachia.svg";
import { ApplicationFooter } from "@/components/application-footer";
import { useState } from "react";
import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";

import { useRegistrationTournament } from "@/features/tournament/api/use-registration-tournament";
import { useOwnTournamentRegistrations } from "@/features/tournament/api/use-own-tournament-registrations";
import { useAdditionalTournamentDocuments } from "@/features/tournament/api/use-additional-tournament-documents";
import type { OwnerRegistration, RegistrationCreated, Tournament } from "@/features/tournament/api/tournaments";
import TournamentRegistrationPanel from "@/features/tournament/components/tournament-registration-panel";
import TournamentRegistrationForm from "@/features/tournament/components/tournament-registration-form";
import { TournamentDocuments } from "@/features/tournament/components/tournament-documents";
import "@/features/tournament/components/tournament-registration.css";

type Props = {
  tournamentId?: number;
  registrationNumber?: string;
  invalidLink?: boolean;
  user: User | null;
  authReady: boolean;
  authError: TranslationKey | null;
  signInButton: ReactNode;
  language?: AppLanguage;
};

const locale = (language: AppLanguage) => language === "pt" ? "pt-BR" : "en-US";

function eventDate(value: string, language: AppLanguage): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? i18n.t("toBeConfirmed", { lng: language, ns: "common" }) : new Intl.DateTimeFormat(locale(language), { dateStyle: "medium", timeStyle: "medium" }).format(date);
}

function registrationWindow(tournament: Tournament, language: AppLanguage): string {
  const t = i18n.getFixedT(language, "common");
  if (tournament.is_registration_closed) return t("newRegistrationsClosedNotice");
  if (!tournament.registration_opens_on || !tournament.registration_closes_on) {
    return t("registrationWindowUnconfirmed");
  }
  return `${t("from")} ${eventDate(`${tournament.registration_opens_on}T00:00:00-03:00`, language)} ${t("to")} ${eventDate(`${tournament.registration_closes_on}T23:59:59-03:00`, language)}`;
}

function selectOwnActiveRegistration(registrations: OwnerRegistration[] | undefined, accountId: string): OwnerRegistration | null {
  const activeRegistrations = (registrations ?? []).filter((registration) => registration.registration_status !== "cancelled");
  if (activeRegistrations.some((registration) => registration.user_id !== undefined)) {
    return activeRegistrations.find((registration) => registration.user_id === accountId) ?? null;
  }
  return activeRegistrations[0] ?? null;
}

function SignedInRegistration({
  user,
  tournament,
  language,
  registrationNumber,
}: {
  user: User;
  tournament: Tournament;
  language: AppLanguage;
  registrationNumber?: string;
}) {
  const { t } = useTranslation("common", { lng: language });
  const ownRegistrationsQuery = useOwnTournamentRegistrations(registrationNumber ? undefined : tournament.id, user.id);
  const additionalDocuments = useAdditionalTournamentDocuments(user.id, tournament.id, !registrationNumber);
  const [createdRegistration, setCreatedRegistration] = useState<RegistrationCreated | null>(null);
  const [cancelledNumber, setCancelledNumber] = useState<string>();
  const activeRegistration = createdRegistration ?? selectOwnActiveRegistration(ownRegistrationsQuery.data, user.id);
  const cancelledRegistrations = ownRegistrationsQuery.data?.filter(registration =>
    registration.registration_status === "cancelled" && (
      user.app_metadata?.karlbruder_role === "admin"
        ? registration.user_id === user.id
        : !registration.user_id || registration.user_id === user.id
    ),
  );

  const selectedRegistrationNumber = registrationNumber ?? cancelledNumber ?? activeRegistration?.registration_number;
  const personalRegistrationUrl = `/tournaments/registration?tournament_id=${tournament.id}`;
  const unavailable = tournament.is_registration_closed || !tournament.registration_opens_on || !tournament.registration_closes_on;

  const handleRegistrationCreated = (registration: RegistrationCreated) => {
    setCreatedRegistration(registration);
    void ownRegistrationsQuery.refetch();
  };

  return (
    <>
      <p className="registration-signed-in">{t("youSignedInAs")} {user.email}.</p>
      {!registrationNumber && additionalDocuments.isError && (
        <p className="registration-notice" role="alert">
          {language === "en" ? "Could not load additional documents." : "Não foi possível carregar os documentos adicionais."}
          {" "}<button type="button" onClick={() => void additionalDocuments.refetch()}>{t("retry")}</button>
        </p>
      )}
      {!registrationNumber && (selectedRegistrationNumber || (ownRegistrationsQuery.isSuccess && unavailable)) && (
        <TournamentDocuments policies={tournament.acceptance_content[language].policies} tournamentId={tournament.id}
          additionalDocuments={additionalDocuments.data} userId={user.id} language={language} />
      )}
      {!selectedRegistrationNumber && ownRegistrationsQuery.isPending ? (
        <p className="registration-notice" role="status">{t("loadingTournamentDetails")}</p>
      ) : !selectedRegistrationNumber && ownRegistrationsQuery.isError ? (
        <div><p role="alert">{t("couldNotLoadRegistration")}</p><button onClick={() => void ownRegistrationsQuery.refetch()}>{t("retry")}</button></div>
      ) : selectedRegistrationNumber ? (
        <TournamentRegistrationPanel
          tournament={tournament}
          user={user}
          key={selectedRegistrationNumber}
          registrationNumber={selectedRegistrationNumber}
          language={language}
          onCancelled={() => setCancelledNumber(selectedRegistrationNumber)}
        />
      ) : tournament.is_registration_closed ? (
        <p className="registration-notice" role="status">{t("newRegistrationsClosedByOrganizers")}</p>
      ) : !tournament.registration_opens_on || !tournament.registration_closes_on ? (
        <p className="registration-notice" role="status">{t("registrationConfigurationPending")}</p>
      ) : (
        <TournamentRegistrationForm
          tournament={tournament}
          user={user}
          additionalDocuments={additionalDocuments.data}
          language={language}
          onRegistrationCreated={handleRegistrationCreated}
        />
      )}
      {(registrationNumber || cancelledNumber) && <p><a href={personalRegistrationUrl}>{t("backToPersonalRegistration")}</a></p>}
      {!registrationNumber && !cancelledNumber && Boolean(cancelledRegistrations?.length) && (
        <section className="registration-card">
          <h2>{t("cancelledRegistrations")}</h2>
          <ul>{cancelledRegistrations?.map(({ registration_number: number }) => (
            <li key={number}><a href={`${personalRegistrationUrl}&registration_number=${encodeURIComponent(number)}`}>{number}</a></li>
          ))}</ul>
        </section>
      )}
    </>
  );
}

export default function TournamentRegistration({
  user, authReady, authError, signInButton, language = "pt", tournamentId, registrationNumber, invalidLink = false,
}: Props) {
  const { t } = useTranslation("common", { lng: language });
  const { data: tournament, error, isFetching: loading, refetch } = useRegistrationTournament(tournamentId, user?.id, !invalidLink && (!registrationNumber || Boolean(authReady && user)));

  const loadIssue = error
    ? error.message === "http-401" ? "unauthorized" : error.message === "http-404" ? "missing" : "request"
    : tournament === null ? "missing" : null;

  const showEventCover = !user && !registrationNumber && !invalidLink &&
    !loading && !loadIssue && tournament && /^Monomachia\b/i.test(tournament.name);

  return (
    <div className="registration-page" lang={locale(language)}>
      <main className="registration-main">
        <a className="registration-back" href="/">← {t("tournamentStart")}</a>
        <div className={showEventCover ? "registration-cover" : "registration-intro"}>
          <div>
            {!showEventCover && <p className="registration-eyebrow">{tournamentId ? tournament?.name ?? "Karlbrüder" : "Monomachia · Karlbrüder"}</p>}
            <h1 className={showEventCover ? "registration-eyebrow" : undefined}>{t("personalRegistration")}</h1>
            {showEventCover && <h2>{tournament.name}</h2>}
            <p>{t(registrationNumber ? "followPaymentRegistrationStatus" : "tournamentDetailsIntro")}</p>
          </div>
          {showEventCover && <div className="registration-cover-mark"><img src={monomachiaMark} alt="" /></div>}
        </div>

        {invalidLink ? (
          <p className="registration-notice" role="alert">{t("registrationLinkInvalid")}</p>
        ) : registrationNumber && !authReady ? (
          <p role="status">{t("restoringSession")}</p>
        ) : registrationNumber && !user ? (
          <section className="registration-card"><h2>{t("yourRegistration")}</h2><p>{t("signInToViewRegistration")}</p>{signInButton}</section>
        ) : loading ? (
          <p className="registration-notice" role="status">{t("loadingTournamentDetails")}</p>
        ) : loadIssue ? (
          <div>
            <p className="registration-notice" role="alert">
              {authError ? t(authError) : loadIssue === "missing"
                ? t("tournamentNotAvailable")
                : loadIssue === "unauthorized"
                  ? t("accessToTournamentDetailsWasDenied")
                  : t("unableToLoadTournamentDetails")}
            </p>
            {authError && !user && signInButton}
            {loadIssue === "request" && (
              <button type="button" onClick={() => void refetch()}>{t("retry")}</button>
            )}
          </div>
        ) : tournament && (
          <div className="registration-layout">
            <div className="registration-flow">
              {!authReady ? (
                <section className="registration-card" aria-labelledby="registration-next-title">
                  <h2 id="registration-next-title">{t("yourRegistration")}</h2>
                  <p role="status">{t("restoringSession")}</p>
                </section>
              ) : !user ? (
                <section className="registration-card" aria-labelledby="registration-next-title">
                  <h2 id="registration-next-title">{t("yourRegistration")}</h2>
                  <p>{t("signInToRegisterTournament")}</p>
                  {signInButton}
                </section>
              ) : (
                <SignedInRegistration key={`${user.id}:${tournament.id}:${registrationNumber ?? ""}`} user={user} tournament={tournament} language={language} registrationNumber={registrationNumber} />
              )}
              {authError && <p className="registration-auth-error" role="alert">{t(authError)}</p>}
            </div>

            <aside className="registration-summary">
              <section className="registration-card registration-next" aria-labelledby="event-name">
                {!showEventCover && <p className="registration-eyebrow">{t("tournament")}</p>}
                <h2 id="event-name">{showEventCover ? t("tournament") : tournament.name}</h2>
                <p>{t("browserTimeZoneNotice")}</p>
                <dl className="registration-facts">
                  <div><dt>{t("tournamentStart")}</dt><dd>{eventDate(tournament.starts_at, language)}</dd></div>
                  {tournament.ends_at && <div><dt>{t("tournamentEnd")}</dt><dd>{eventDate(tournament.ends_at, language)}</dd></div>}
                  <div><dt>{t("discipline")}</dt><dd>{tournament.discipline === "longsword" ? t("longsword") : tournament.discipline || t("toBeConfirmed")}</dd></div>
                  <div><dt>{t("location")}</dt><dd>{tournament.location || t("toBeConfirmed")}</dd></div>
                  <div><dt>{t("registrationWindow")}</dt><dd>{registrationWindow(tournament, language)}</dd></div>
                </dl>
                {!user && !registrationNumber && <p className="registration-seat-note">{t("registrationSubmissionNotice")}</p>}
              </section>
            </aside>
          </div>
        )}
      </main>
      <ApplicationFooter />
    </div>
  );
}
