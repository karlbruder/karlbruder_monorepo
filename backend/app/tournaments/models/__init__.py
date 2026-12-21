"""Tournament-owned records and associations in PostgreSQL public."""

from .tournament import Tournament
from .tournament_document import TournamentDocument
from .tournament_document_version import TournamentDocumentVersion
from .tournament_tag import TournamentTag
from .registration_tag import RegistrationTag
from .tournament_product import TournamentProduct
from .tournament_registration import TournamentRegistration
from .tournament_registration_document import TournamentRegistrationDocument
from .registration_acceptance import RegistrationAcceptance
from .tournament_payment_settings import TournamentPaymentSettings
from .payment_proof_review import PaymentProofReview
from .payment_proof_payment import PaymentProofPayment
from .registration_upgrade_request import RegistrationUpgradeRequest
from .registration_upgrade_event import RegistrationUpgradeEvent
from .discipline import Discipline
from .tournament_discipline import TournamentDiscipline
from .tournament_arena import TournamentArena
from .competitor import Competitor
from .bracket import Bracket
from .swiss_plan_pairing import SwissPlanPairing
from .phase import Phase
from .competition_round import CompetitionRound
from .round_arena import RoundArena
from .match import Match
from .match_exchange import MatchExchange

__all__ = [
    "Tournament",
    "TournamentDocument",
    "TournamentDocumentVersion",
    "TournamentTag",
    "RegistrationTag",
    "TournamentProduct",
    "TournamentRegistration",
    "TournamentRegistrationDocument",
    "RegistrationAcceptance",
    "TournamentPaymentSettings",
    "PaymentProofReview",
    "PaymentProofPayment",
    "RegistrationUpgradeRequest",
    "RegistrationUpgradeEvent",
    "Discipline",
    "TournamentDiscipline",
    "TournamentArena",
    "Competitor",
    "Bracket",
    "SwissPlanPairing",
    "Phase",
    "CompetitionRound",
    "RoundArena",
    "Match",
    "MatchExchange",
]
