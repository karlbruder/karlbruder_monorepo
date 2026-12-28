"""Bracket rule and pairing failures."""

from typing import NoReturn


class BracketError(ValueError):
    pass


class BracketInputError(BracketError):
    """The request itself is wrong, whatever the bracket's state."""


class PairingAuthorizationRequired(BracketError):
    pass


class PairingError(ValueError):
    pass


class AuthorizationRequired(PairingError):
    pass


def fail(message: str) -> NoReturn:
    raise BracketError(message)


def fail_input(message: str) -> NoReturn:
    raise BracketInputError(message)
