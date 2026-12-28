import { isInitialized, wrapReactRouterRouting } from "@sentry/react";
import { Navigate, Route, Routes } from "react-router-dom";

import { ApplicationLayout } from "@/app/routes/application-layout";
import { AuthenticatedLayout } from "@/app/routes/authenticated-layout";
import ChangePasswordRoute from "@/app/routes/auth/change-password-route";
import CheckEmailRoute from "@/app/routes/auth/check-email-route";
import PasswordRecoveryRoute from "@/app/routes/auth/password-recovery-route";
import ResetPasswordRoute from "@/app/routes/auth/reset-password-route";
import SignInRoute from "@/app/routes/auth/sign-in-route";
import SignUpRoute from "@/app/routes/auth/sign-up-route";
import TournamentCreateRoute from "@/app/routes/staff/tournament-create-route";
import HomeRoute from "@/app/routes/home-route";
import { LegalDocumentRoute } from "@/app/routes/legal-document-route";
import { StaffAccountsRoute } from "@/app/routes/staff/staff-accounts-route";
import { StaffCatalogRoute } from "@/app/routes/staff/staff-catalog-route";
// Keep the staff route first. Its stylesheets must load before the shared bracket styles.
import { StaffTournamentBracketRoute } from "@/app/routes/staff/staff-tournament-bracket-route";
import TournamentBracketRoute from "@/app/routes/tournament/tournament-bracket-route";
import TournamentCatalogRoute from "@/app/routes/tournament/tournament-catalog-route";
import { PaymentReviewRoute } from "@/app/routes/staff/payment-review-route";
import { PersonalRegistrationsRoute } from "@/app/routes/tournament/personal-registrations-route";
import { RegistrationRefundRoute } from "@/app/routes/staff/registration-refund-route";
import RegistrationRoute, { LegacyRegistrationRedirect } from "@/app/routes/tournament/registration-route";
import { RegistrationUpgradeQueueRoute } from "@/app/routes/staff/registration-upgrade-queue-route";
import { StaffAthletesRoute } from "@/app/routes/staff/staff-athletes-route";
import { StaffLayout } from "@/app/routes/staff/staff-layout";
import { StaffMessagingRoute } from "@/app/routes/staff/staff-messaging-route";
import { StaffTournamentDetailRoute } from "@/app/routes/staff/staff-tournament-detail-route";
import { StaffTournamentListRoute } from "@/app/routes/staff/staff-tournament-list-route";
import { StaffWaitlistRoute } from "@/app/routes/staff/staff-waitlist-route";
import { routes } from "@/routes";

const AppRoutes = isInitialized()
  ? wrapReactRouterRouting(Routes)
  : Routes;

export default function AppRouter() {
  return (
    <AppRoutes>

      <Route element={<ApplicationLayout />}>

        {/* Public routes */}

        <Route
          path={routes.tournaments}
          element={<TournamentCatalogRoute />}
        />

        <Route
          path={routes.tournament}
          element={<TournamentBracketRoute />}
        />

        <Route
          path={routes.terms}
          element={<LegalDocumentRoute documentType="terms" />}
        />

        <Route
          path={routes.privacy}
          element={<LegalDocumentRoute documentType="privacy" />}
        />

        <Route
          path={routes.legacyTournamentRegistration}
          element={<LegacyRegistrationRedirect />}
        />

        <Route
          path={routes.tournamentRegistration}
          element={<RegistrationRoute />}
        />

        <Route path={routes.tournamentMatch} element={<TournamentBracketRoute />} />

        {/* Authentication */}

        <Route
          path={routes.signIn}
          element={<SignInRoute />}
        />

        <Route
          path={routes.signUp}
          element={<SignUpRoute />}
        />

        <Route
          path={routes.checkEmail}
          element={<CheckEmailRoute />}
        />

        <Route
          path={routes.recover}
          element={<PasswordRecoveryRoute />}
        />

        <Route
          path={routes.newPassword}
          element={<ResetPasswordRoute />}
        />

        {/* Authenticated routes */}

        <Route element={<AuthenticatedLayout />}>

          <Route
            path={routes.password}
            element={<ChangePasswordRoute />}
          />

          <Route
            path={routes.home}
            element={<HomeRoute />}
          />

          <Route
            path={routes.registrations}
            element={<PersonalRegistrationsRoute />}
          />

          {/* Staff routes */}

          <Route element={<StaffLayout matchWorkspace />}>
            <Route path={routes.staffTournamentMatch} element={<StaffTournamentBracketRoute />} />
          </Route>

          <Route element={<StaffLayout />}>

            {/* Create bracket */}

            <Route
              path={routes.staffTournamentAdd}
              element={<TournamentCreateRoute />}
            />

            {/* Tournament administration */}

            <Route
              path={routes.staffTournaments}
              element={<StaffTournamentListRoute />}
            />

            <Route
              path={routes.staffTournament}
              element={<StaffTournamentDetailRoute />}
            />

            <Route
              path={routes.staffTournamentBracket}
              element={<StaffTournamentBracketRoute />}
            />

            <Route
              path={routes.staffTournamentMessaging}
              element={<StaffMessagingRoute />}
            />

            <Route
              path={routes.staffTournamentWaitlist}
              element={<StaffWaitlistRoute />}
            />

            <Route
              path={routes.staffTournamentAthletes}
              element={<StaffAthletesRoute />}
            />

            <Route
              path={routes.staffTournamentAthlete}
              element={<StaffAthletesRoute />}
            />

            {/* Payments */}

            <Route
              path={routes.staffPaymentReviews}
              element={<PaymentReviewRoute />}
            />

            <Route
              path={routes.staffPaymentReview}
              element={<PaymentReviewRoute />}
            />

            <Route
              path={routes.staffUpgradeRequests}
              element={<RegistrationUpgradeQueueRoute />}
            />

            <Route
              path={routes.staffRefunds}
              element={<RegistrationRefundRoute />}
            />

            <Route
              path={routes.staffProducts}
              element={<StaffCatalogRoute />}
            />

            {/* Users */}

            <Route
              path={routes.staffUsers}
              element={<StaffAccountsRoute />}
            />

          </Route>

        </Route>

        {/* Route not found */}

        <Route
          path="*"
          element={<Navigate to={routes.home} replace />}
        />

      </Route>

    </AppRoutes>
  );
}