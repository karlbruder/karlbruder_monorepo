class CompetitionError(ValueError):
    pass


def fail(message):
    raise CompetitionError(message)
