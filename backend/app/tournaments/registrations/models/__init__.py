"""Tournament registration records and associations."""

from .registration_acceptance import RegistrationAcceptance
from .registration_tag import RegistrationTag
from .registration_upgrade_event import RegistrationUpgradeEvent
from .registration_upgrade_request import RegistrationUpgradeRequest
from .tournament_discipline_entry import TournamentDisciplineEntry
from .tournament_registration import TournamentRegistration
from .tournament_registration_document import TournamentRegistrationDocument

__all__ = [
    "RegistrationAcceptance",
    "RegistrationTag",
    "RegistrationUpgradeEvent",
    "RegistrationUpgradeRequest",
    "TournamentDisciplineEntry",
    "TournamentRegistration",
    "TournamentRegistrationDocument",
]
