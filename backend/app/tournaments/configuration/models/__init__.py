"""Tournament configuration records."""

from .discipline import Discipline
from .tournament_arena import TournamentArena
from .tournament_bracket_settings import TournamentBracketSettings
from .tournament_discipline import TournamentDiscipline
from .tournament_discipline_rules import TournamentDisciplineRules
from .tournament_document import TournamentDocument
from .tournament_document_version import TournamentDocumentVersion
from .tournament_tag import TournamentTag

__all__ = [
    "Discipline",
    "TournamentArena",
    "TournamentBracketSettings",
    "TournamentDiscipline",
    "TournamentDisciplineRules",
    "TournamentDocument",
    "TournamentDocumentVersion",
    "TournamentTag",
]
