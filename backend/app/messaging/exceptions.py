"""Failures while preparing, sending and reading announcements."""


class MessagingFileError(Exception):
    """An announcement file could not be used."""


class MessagingFileNotFoundError(MessagingFileError):
    """The requested file does not exist or is not visible to the caller."""


class MessagingFileTooLargeError(MessagingFileError):
    """An upload exceeded the per-file size limit."""


class MessagingFileTypeError(MessagingFileError):
    """The filename, content type or file bytes are not supported."""


class MessagingFileInvalidError(MessagingFileError):
    """The requested file data or selection is invalid."""


class MessageError(ValueError):
    """An announcement request could not be satisfied."""


class MessageRejectedError(MessageError):
    """The draft, its sender or its file selection cannot be reviewed."""


class MessageConflictError(MessageError):
    """The reviewed message can no longer be confirmed."""


class MessageNotFoundError(MessageError):
    """The requested message does not exist."""
