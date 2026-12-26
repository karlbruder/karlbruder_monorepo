from app.tournaments.exceptions import TournamentError


class ParentalConsentFormRequiredError(TournamentError):
    """The participant is a minor and must attach a parental consent form."""


class ParentalConsentFormNotAllowedError(TournamentError):
    """An adult must not attach a parental consent form."""
