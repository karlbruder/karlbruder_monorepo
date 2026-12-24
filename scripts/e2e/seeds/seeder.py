"""Run feature seeds in a fixed order and assemble the browser fixture contract."""

from collections.abc import Callable

from sqlalchemy.orm import Session

from seeds.password_recovery import seed_password_recovery
from seeds.staff_role_changes import seed_staff_role_changes
from seeds.staff_athlete_management import seed_staff_athlete_management
from seeds.authorization import seed_authorization
from seeds.cancellation_refunds import seed_cancellation_refunds
from seeds.payment_resubmission import seed_payment_resubmission
from seeds.tournament_administration import seed_tournament_administration
from seeds.tournaments import seed_tournaments
from seeds.tournament_documents import seed_tournament_documents
from seeds.minor_consent import seed_minor_consent
from seeds.messaging import seed_messaging
from seeds.tournament_list_status import seed_tournament_list_status
from seeds.tag_tie_breaks import seed_tag_tie_breaks


# All features depend on accounts. None currently consumes another feature's output.
# The first seed retains its historical top-level keys. Others use one namespace.
FEATURE_SEEDS: tuple[tuple[str | None, Callable[[Session, dict], dict]], ...] = (
    (None, seed_tournaments),
    ('payment_resubmission', seed_payment_resubmission),
    ('cancellationRefunds', seed_cancellation_refunds),
    ('authorization', seed_authorization),
    ('staff_role_changes', seed_staff_role_changes),
    ('password_recovery', seed_password_recovery),
    ('tournament_administration', seed_tournament_administration),
    ('staff_athlete_management', seed_staff_athlete_management),
    ('tournament_documents', seed_tournament_documents),
    ('minor_consent', seed_minor_consent),
    ('messaging', seed_messaging),
    ('tournament_list_status', seed_tournament_list_status),
    ('tag_tie_breaks', seed_tag_tie_breaks),
)


def seed_features(session: Session, accounts: dict) -> dict:
    """Preserve feature-owned commits and stop before publishing partial metadata.

    Auth accounts and S3 writes are outside SQL transactions. On failure the
    runner discards the entire disposable stack, including already committed data.
    """
    metadata = {}
    for namespace, seed in FEATURE_SEEDS:
        try:
            result = seed(session, accounts)
            fragment = result if namespace is None else {namespace: result}
            duplicates = metadata.keys() & fragment.keys()
            if duplicates:
                raise ValueError(f'Duplicate fixture metadata keys: {sorted(duplicates)}')
            metadata.update(fragment)
        except Exception as error:
            raise RuntimeError(f'E2E feature seed failed: {seed.__name__}') from error
    return metadata
