"""Tournament-owned records and associations in PostgreSQL public."""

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
    TournamentRegistration,
    TournamentRegistrationDocument,
)

from .tournament import Tournament
from .tournament_document import TournamentDocument
from .tournament_document_version import TournamentDocumentVersion
from .tournament_tag import TournamentTag
from .discipline import Discipline
from .tournament_bracket_settings import TournamentBracketSettings
from .tournament_arena import TournamentArena
from .tournament_discipline import TournamentDiscipline
from .tournament_discipline_rules import TournamentDisciplineRules
from .tournament_discipline_entry import TournamentDisciplineEntry
from .competitor import Competitor
from .bracket import Bracket
from .swiss_plan_pairing import SwissPlanPairing
from .phase import Phase
from .tie_break import TieBreak
from .tie_break_match import TieBreakMatch
from .tie_break_placement import TieBreakPlacement
from .round import Round
from .round_arena import RoundArena
from .match import Match
from .match_exchange import MatchExchange
from .penalty import Penalty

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
