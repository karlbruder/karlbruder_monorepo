"""Failures while preparing private files for an announcement."""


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
