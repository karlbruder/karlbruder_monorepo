"""Bracket rule and pairing failures."""


class BracketError(ValueError):
    pass


class PairingAuthorizationRequired(BracketError):
    pass


class PairingError(ValueError):
    pass


class AuthorizationRequired(PairingError):
    pass


def fail(message):
    raise BracketError(message)
