import { isInitialized, wrapReactRouterRouting } from "@sentry/react";
import { Navigate, Route, Routes } from "react-router-dom";

import { accountRoutes } from "@/config/account-routes";
import { legalRoutes } from "@/config/legal-routes";

import { StaffAccountsRoute } from "@/app/routes/staff-accounts-route";

import { RegistrationUpgradeQueueRoute } from "@/app/routes/tournament/registration-upgrade-queue-route";

import { StaffLayout } from "@/app/routes/tournament/staff-layout";

import {
  StaffTournamentListRoute,
  StaffTournamentCreateRoute,
  StaffTournamentDetailRoute,
} from "@/app/routes/tournament/staff-tournament-route";

import { StaffMessagingRoute } from "@/app/routes/tournament/staff-messaging-route";
import { StaffWaitlistRoute } from "@/app/routes/tournament/staff-waitlist-route";
import { StaffAthletesRoute } from "@/app/routes/tournament/staff-athletes-route";
import { PaymentReviewRoute } from "@/app/routes/tournament/payment-review-route";
import { RegistrationRefundRoute } from "@/app/routes/tournament/registration-refund-route";

import { ApplicationLayout } from "@/app/routes/application-layout";
import { AuthenticatedLayout } from "@/app/routes/authenticated-layout";

import HomeRoute from "@/app/routes/home-route";

import { LegalDocumentRoute } from "@/app/routes/legal-document-route";
import { PersonalRegistrationsRoute } from "@/app/routes/tournament/personal-registrations-route";

import RegistrationRoute from "@/app/routes/tournament/registration-route";

import SignInRoute from "@/app/routes/auth/sign-in-route";
import SignUpRoute from "@/app/routes/auth/sign-up-route";
import PasswordRecoveryRoute from "@/app/routes/auth/password-recovery-route";
import CheckEmailRoute from "@/app/routes/auth/check-email-route";
import ResetPasswordRoute from "@/app/routes/auth/reset-password-route";
import ChangePasswordRoute from "@/app/routes/auth/change-password-route";

// CHAVES DE TORNEIOS
import BracketsRoute from "@/app/routes/tournament/brackets-route";
import BracketsCreateRoute from "@/app/routes/brackets-create-route";
import BracketCompetitionRoute, { StaffBracketCompetitionRoute } from "@/app/routes/tournament/bracket-competition-route";

const AppRoutes = isInitialized()
  ? wrapReactRouterRouting(Routes)
  : Routes;


export default function AppRouter() {
  return (
    <AppRoutes>

      <Route element={<ApplicationLayout />}>

        {/* ROTAS PÚBLICAS */}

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


        {/* AUTENTICAÇÃO */}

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


        {/* ROTAS AUTENTICADAS */}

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


          {/* ROTAS ADMINISTRATIVAS */}

          <Route element={<StaffLayout />}>

            {/* NOVO FORMULÁRIO DE TORNEIOS */}

            <Route
              path="/staff/tournaments/create-competition"
              element={<BracketsCreateRoute />}
            />
            <Route
              path="/chaves/novo"
              element={<Navigate to="/staff/tournaments/create-competition" replace />}
            />


            {/* ADMINISTRAÇÃO DE TORNEIOS */}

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


            {/* PAGAMENTOS */}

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


            {/* USUÁRIOS */}

            <Route
              path="/staff/users"
              element={<StaffAccountsRoute />}
            />

          </Route>

        </Route>


        {/* ROTA NÃO ENCONTRADA */}

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Route>

    </AppRoutes>
  );
}