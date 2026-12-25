"""Tournament-owned records and associations in PostgreSQL public."""

from .tournament import Tournament
from .tournament_document import TournamentDocument
from .tournament_document_version import TournamentDocumentVersion
from .tournament_tag import TournamentTag
from .registration_tag import RegistrationTag
from .tournament_product import TournamentProduct
from .tournament_product_discipline import TournamentProductDiscipline
from .tournament_registration import TournamentRegistration
from .tournament_registration_document import TournamentRegistrationDocument
from .registration_acceptance import RegistrationAcceptance
from .tournament_payment_settings import TournamentPaymentSettings
from .payment_proof_review import PaymentProofReview
from .payment_proof_payment import PaymentProofPayment
from .registration_upgrade_request import RegistrationUpgradeRequest
from .registration_upgrade_event import RegistrationUpgradeEvent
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
