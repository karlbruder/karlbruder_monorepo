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
import RegistrationRoute from "@/app/routes/tournament/registration-route";
import { RegistrationUpgradeQueueRoute } from "@/app/routes/tournament/registration-upgrade-queue-route";
import { StaffAthletesRoute } from "@/app/routes/tournament/staff-athletes-route";
import { StaffLayout } from "@/app/routes/tournament/staff-layout";
import { StaffMessagingRoute } from "@/app/routes/tournament/staff-messaging-route";
import {
  StaffTournamentCreateRoute,
  StaffTournamentDetailRoute,
  StaffTournamentListRoute,
} from "@/app/routes/tournament/staff-tournament-route";
import { StaffWaitlistRoute } from "@/app/routes/tournament/staff-waitlist-route";
import { accountRoutes } from "@/config/account-routes";
import { legalRoutes } from "@/config/legal-routes";

const AppRoutes = isInitialized()
  ? wrapReactRouterRouting(Routes)
  : Routes;

export default function AppRouter() {
  return (
    <AppRoutes>

      <Route element={<ApplicationLayout />}>

        {/* Public routes */}

        <Route
          path="/chaves"
          element={<BracketsRoute />}
        />

        <Route
          path="/chaves/:tournamentId"
          element={<BracketCompetitionRoute />}
        />

        <Route
          path={legalRoutes.terms}
          element={<LegalDocumentRoute documentType="terms" />}
        />

        <Route
          path={legalRoutes.privacy}
          element={<LegalDocumentRoute documentType="privacy" />}
        />

        <Route
          path="/tournaments/registration"
          element={<RegistrationRoute />}
        />

        {/* Authentication */}

        <Route
          path={accountRoutes.signIn}
          element={<SignInRoute />}
        />

        <Route
          path={accountRoutes.signUp}
          element={<SignUpRoute />}
        />

        <Route
          path={accountRoutes.checkEmail}
          element={<CheckEmailRoute />}
        />

        <Route
          path={accountRoutes.recover}
          element={<PasswordRecoveryRoute />}
        />

        <Route
          path={accountRoutes.newPassword}
          element={<ResetPasswordRoute />}
        />

        {/* Authenticated routes */}

        <Route element={<AuthenticatedLayout />}>

          <Route
            path={accountRoutes.password}
            element={<ChangePasswordRoute />}
          />

          <Route
            path="/"
            element={<HomeRoute />}
          />

          <Route
            path="/registrations"
            element={<PersonalRegistrationsRoute />}
          />

          {/* Staff routes */}

          <Route element={<StaffLayout />}>

            {/* Create competition */}

            <Route
              path="/staff/tournaments/create-competition"
              element={<BracketsCreateRoute />}
            />
            <Route
              path="/chaves/novo"
              element={<Navigate to="/staff/tournaments/create-competition" replace />}
            />

            {/* Tournament administration */}

            <Route
              path="/staff/tournaments"
              element={<StaffTournamentListRoute />}
            />

            <Route
              path="/staff/tournaments/new"
              element={<StaffTournamentCreateRoute />}
            />

            <Route
              path="/staff/tournaments/:tournamentId"
              element={<StaffTournamentDetailRoute />}
            />

            <Route
              path="/staff/tournaments/:tournamentId/competition"
              element={<StaffBracketCompetitionRoute />}
            />

            <Route
              path="/staff/tournaments/:tournamentId/messaging"
              element={<StaffMessagingRoute />}
            />

            <Route
              path="/staff/tournaments/:tournamentId/waitlist"
              element={<StaffWaitlistRoute />}
            />

            <Route
              path="/staff/tournaments/:tournamentId/athletes"
              element={<StaffAthletesRoute />}
            />

            <Route
              path="/staff/tournaments/:tournamentId/athletes/:registrationNumber"
              element={<StaffAthletesRoute />}
            />

            {/* Payments */}

            <Route
              path="/staff/payment-reviews"
              element={<PaymentReviewRoute />}
            />

            <Route
              path="/staff/payment-reviews/:registrationNumber"
              element={<PaymentReviewRoute />}
            />

            <Route
              path="/staff/upgrade-requests"
              element={<RegistrationUpgradeQueueRoute />}
            />

            <Route
              path="/staff/refunds"
              element={<RegistrationRefundRoute />}
            />

            <Route
              path="/staff/products"
              element={<StaffCatalogRoute />}
            />

            {/* Users */}

            <Route
              path="/staff/users"
              element={<StaffAccountsRoute />}
            />

          </Route>

        </Route>

        {/* Route not found */}

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Route>

    </AppRoutes>
  );
}