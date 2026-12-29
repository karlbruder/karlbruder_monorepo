class TournamentError(Exception):
    """A tournament operation could not satisfy its domain requirements."""


class RegistrationInvalidError(TournamentError):
    """The request body is readable but its content is wrong."""


class RegistrationResourceNotFoundError(TournamentError):
    """The requested tournament, registration or document is absent or inaccessible."""


class RegistrationConflictError(TournamentError):
    """A duplicate or lifecycle conflict prevents the operation."""


class TournamentFinishedError(RegistrationConflictError):
    """Completed brackets prevent changes to tournament configuration."""


class CombinedFieldRuleError(TournamentError, ValueError):
    """Two fields that are each valid break a rule together.

    A ValueError too, so create schemas can raise it while validating a body.
    """


class RegistrationDocumentInvalidError(TournamentError):
    """The submitted document metadata or staged upload is invalid."""


class RegistrationDocumentTooLargeError(TournamentError):
    """The document exceeds the allowed size."""


class RegistrationDocumentTypeNotAllowedError(TournamentError):
    """The document has a disallowed content type."""


class UploadEmptyError(Exception):
    """The upload body contained no bytes."""


class UploadTooLargeError(Exception):
    """The upload body exceeded the allowed size while reading."""


class UploadDisallowedTypeError(Exception):
    """Leading bytes did not match an allowed file type."""
