function segment(value: string | number) {
  return encodeURIComponent(String(value));
}

export const routes = {
  home: "/",
  tournaments: "/tournaments",
  tournamentMatch: "/tournaments/:tournamentId/matches/:matchId",
  tournamentMatchHref: (tournamentId: string | number, matchId: string | number) => `/tournaments/${segment(tournamentId)}/matches/${segment(matchId)}`,
  staffTournamentMatch: "/staff/tournaments/:tournamentId/competition/matches/:matchId",
  staffTournamentMatchHref: (tournamentId: string | number, matchId: string | number) => `/staff/tournaments/${segment(tournamentId)}/competition/matches/${segment(matchId)}`,
  tournament: "/tournaments/:tournamentId",
  tournamentHref: (tournamentId: string | number) => `/tournaments/${segment(tournamentId)}`,
  legacyTournamentRegistration: "/tournaments/registration",
  tournamentRegistration: "/tournaments/:tournamentId/registration",
  tournamentRegistrationHref: (tournamentId: number, registrationNumber?: string) => {
    const path = `/tournaments/${tournamentId}/registration`;
    if (!registrationNumber) return path;
    return `${path}?registration_number=${encodeURIComponent(registrationNumber)}`;
  },
  terms: "/terms-of-service",
  privacy: "/privacy-policy",
  signIn: "/account/sign-in",
  signUp: "/account/sign-up",
  checkEmail: "/account/check-email",
  recover: "/account/recover",
  newPassword: "/account/new-password",
  password: "/account/password",
  registrations: "/registrations",
  staffTournaments: "/staff/tournaments",
  staffTournamentAdd: "/staff/tournaments/add",
  staffTournament: "/staff/tournaments/:tournamentId",
  staffTournamentHref: (tournamentId: string | number) => `/staff/tournaments/${segment(tournamentId)}`,
  staffTournamentCompetition: "/staff/tournaments/:tournamentId/competition",
  staffTournamentCompetitionHref: (tournamentId: string | number) => `/staff/tournaments/${segment(tournamentId)}/competition`,
  staffTournamentMessaging: "/staff/tournaments/:tournamentId/messaging",
  staffTournamentMessagingHref: (tournamentId: string | number) => `/staff/tournaments/${segment(tournamentId)}/messaging`,
  staffTournamentWaitlist: "/staff/tournaments/:tournamentId/waitlist",
  staffTournamentWaitlistHref: (tournamentId: string | number) => `/staff/tournaments/${segment(tournamentId)}/waitlist`,
  staffTournamentAthletes: "/staff/tournaments/:tournamentId/athletes",
  staffTournamentAthletesHref: (tournamentId: string | number) => `/staff/tournaments/${segment(tournamentId)}/athletes`,
  staffTournamentAthlete: "/staff/tournaments/:tournamentId/athletes/:registrationNumber",
  staffTournamentAthleteHref: (tournamentId: string | number, registrationNumber: string) =>
    `/staff/tournaments/${segment(tournamentId)}/athletes/${segment(registrationNumber)}`,
  staffPaymentReviews: "/staff/payment-reviews",
  staffPaymentReview: "/staff/payment-reviews/:registrationNumber",
  staffPaymentReviewHref: (registrationNumber: string, documentId?: number) => {
    const path = `/staff/payment-reviews/${segment(registrationNumber)}`;
    return documentId == null ? path : `${path}?document_id=${documentId}`;
  },
  staffUpgradeRequests: "/staff/upgrade-requests",
  staffRefunds: "/staff/refunds",
  staffProducts: "/staff/products",
  staffUsers: "/staff/users",
} as const;
