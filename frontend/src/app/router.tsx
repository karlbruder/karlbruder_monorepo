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
import BracketsCreateRoute from "@/app/routes/brackets-create-route";
import HomeRoute from "@/app/routes/home-route";
import { LegalDocumentRoute } from "@/app/routes/legal-document-route";
import { StaffAccountsRoute } from "@/app/routes/staff-accounts-route";
import { StaffCatalogRoute } from "@/app/routes/staff-catalog-route";
import BracketCompetitionRoute, { StaffBracketCompetitionRoute } from "@/app/routes/tournament/bracket-competition-route";
import BracketsRoute from "@/app/routes/tournament/brackets-route";
import { PaymentReviewRoute } from "@/app/routes/tournament/payment-review-route";
import { PersonalRegistrationsRoute } from "@/app/routes/tournament/personal-registrations-route";
import { RegistrationRefundRoute } from "@/app/routes/tournament/registration-refund-route";
import RegistrationRoute, { LegacyRegistrationRedirect } from "@/app/routes/tournament/registration-route";
import { RegistrationUpgradeQueueRoute } from "@/app/routes/tournament/registration-upgrade-queue-route";
import { StaffAthletesRoute } from "@/app/routes/tournament/staff-athletes-route";
import { StaffLayout } from "@/app/routes/tournament/staff-layout";
import { StaffMessagingRoute } from "@/app/routes/tournament/staff-messaging-route";
import { StaffTournamentDetailRoute } from "@/app/routes/tournament/staff-tournament-detail-route";
import { StaffTournamentListRoute } from "@/app/routes/tournament/staff-tournament-list-route";
import { StaffWaitlistRoute } from "@/app/routes/tournament/staff-waitlist-route";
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
          element={<BracketsRoute />}
        />

        <Route
          path={routes.tournament}
          element={<BracketCompetitionRoute />}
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

        <Route path={routes.tournamentMatch} element={<BracketCompetitionRoute />} />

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
            <Route path={routes.staffTournamentMatch} element={<StaffBracketCompetitionRoute />} />
          </Route>

          <Route element={<StaffLayout />}>

            {/* Create competition */}

            <Route
              path={routes.staffTournamentAdd}
              element={<BracketsCreateRoute />}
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
              path={routes.staffTournamentCompetition}
              element={<StaffBracketCompetitionRoute />}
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