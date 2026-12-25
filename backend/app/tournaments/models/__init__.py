"""Tournament-owned records and associations in PostgreSQL public."""

from app.tournaments.configuration.models import (
    Discipline,
    TournamentArena,
    TournamentBracketSettings,
    TournamentDiscipline,
    TournamentDisciplineRules,
    TournamentDocument,
    TournamentDocumentVersion,
    TournamentTag,
)
from app.tournaments.offerings.models import TournamentProduct, TournamentProductDiscipline
from app.tournaments.payments.models import (
    PaymentProofPayment,
    PaymentProofReview,
    TournamentPaymentSettings,
)
from app.tournaments.registrations.models import (
    RegistrationAcceptance,
    RegistrationTag,
    RegistrationUpgradeEvent,
    RegistrationUpgradeRequest,
    TournamentDisciplineEntry,
    TournamentRegistration,
    TournamentRegistrationDocument,
)

from .tournament import Tournament

from app.tournaments.brackets.models import (
    Bracket,
    Competitor,
    Match,
    MatchExchange,
    Penalty,
    Phase,
    Round,
    RoundArena,
    SwissPlanPairing,
    TieBreak,
    TieBreakMatch,
    TieBreakPlacement,
)

__all__ = [
    "Tournament",
    "TournamentDocument",
    "TournamentDocumentVersion",
    "TournamentTag",
    "RegistrationTag",
    "TournamentProduct",
    "TournamentProductDiscipline",
    "TournamentRegistration",
    "TournamentRegistrationDocument",
    "RegistrationAcceptance",
    "TournamentPaymentSettings",
    "PaymentProofReview",
    "PaymentProofPayment",
    "RegistrationUpgradeRequest",
    "RegistrationUpgradeEvent",
    "Discipline",
    "TournamentBracketSettings",
    "TournamentArena",
    "TournamentDiscipline",
    "TournamentDisciplineRules",
    "TournamentDisciplineEntry",
    "Competitor",
    "Bracket",
    "SwissPlanPairing",
    "Phase",
    "TieBreak",
    "TieBreakMatch",
    "TieBreakPlacement",
    "Round",
    "RoundArena",
    "Match",
    "MatchExchange",
    "Penalty",
]
