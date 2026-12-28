"""Bracket rule and pairing failures."""

from typing import NoReturn


class BracketError(ValueError):
    pass


class PairingAuthorizationRequired(BracketError):
    pass


class PairingError(ValueError):
    pass


class AuthorizationRequired(PairingError):
    pass


def fail(message: str) -> NoReturn:
    raise BracketError(message)
