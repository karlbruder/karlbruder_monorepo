from concurrent.futures import ThreadPoolExecutor, TimeoutError
from copy import deepcopy
from datetime import UTC, datetime
from threading import Event
from uuid import uuid4

import pytest
from pydantic import ValidationError
from sqlalchemy import delete, event, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.models import User
from app.tournaments.exceptions import ConductionConflictError, RegistrationConflictError, RegistrationNotAllowedError, RegistrationResourceNotFoundError
from app.tournaments.models import ConductionConfigVersion, ConductionMutationReceipt, Tournament, TournamentConduction
from app.tournaments.services.tournament_administration import delete_tournament
from app.tournaments.services.tournament_conduction import (
    read_conduction, replace_conduction_configuration, start_conduction,
)

pytest_plugins = ["tests.tournaments.test_conduction_configuration"]


@pytest.fixture
def admins():
    return [User(id=uuid4(), app_metadata={"karlbruder_role": "admin"}) for _ in range(2)]


@pytest.fixture
def tournaments(db_session):
    rows = [Tournament(name="Conduction fixture", slug=f"conduction-{uuid4().hex}",
                       starts_at=datetime(2027, 1, 1, tzinfo=UTC), is_internal=False)
            for _ in range(2)]
    db_session.add_all(rows)
    db_session.flush()
    ids = [row.id for row in rows]
    db_session.commit()
    return ids


def save(session, actor, tournament_id, configuration, revision=0, key="save"):
    return replace_conduction_configuration(session, actor, tournament_id, configuration,
                                            expected_revision=revision, idempotency_key=key)


def start(session, actor, tournament_id, revision=1, key="start"):
    return start_conduction(session, actor, tournament_id, expected_revision=revision, idempotency_key=key)


def test_versions_start_and_other_tournaments_are_independent(db_session, admins, tournaments, monomachia):
    first, second = tournaments
    assert read_conduction(db_session, admins[0], first)["revision"] == 0
    assert db_session.scalar(select(TournamentConduction)) is None
    old = save(db_session, admins[0], first, monomachia)
    changed = deepcopy(monomachia)
    changed["phases"][0]["regular_ending"]["valid_bound_limit"] = 5
    new = save(db_session, admins[1], first, changed, 1, "edit")
    other = save(db_session, admins[0], second, monomachia)
    bound = start(db_session, admins[1], first, 2)
    assert (old["draft"]["version"], new["draft"]["version"], bound["revision"]) == (1, 2, 3)
    assert bound["state"] == "running" and bound["bound"] == new["draft"]
    assert save(db_session, admins[1], second, changed, 1, "other-edit")["draft"]["version"] == 2
    assert read_conduction(db_session, admins[0], first) == bound
    assert old["draft"]["configuration"] != new["draft"]["configuration"]
    assert other["draft"]["configuration"] == old["draft"]["configuration"]
    with pytest.raises(ConductionConflictError, match="configuration_locked"):
        save(db_session, admins[0], first, monomachia, 3, "late")
    assert db_session.scalar(select(ConductionConfigVersion).where(ConductionConfigVersion.id == old["draft"]["id"]))
    with pytest.raises(RegistrationConflictError, match="conduction history"):
        delete_tournament(db_session, admins[0], first)


def test_receipts_replay_original_response_and_reject_reuse_or_stale(db_session, admins, tournaments, monomachia):
    tournament = tournaments[0]
    accepted = save(db_session, admins[0], tournament, monomachia)
    save(db_session, admins[1], tournament, monomachia, 1, "other")
    assert save(db_session, admins[0], tournament, monomachia) == accepted
    changed = deepcopy(monomachia)
    changed["phases"][0]["regular_ending"]["running_seconds"] = 120
    with pytest.raises(ConductionConflictError, match="idempotency_key_reused"):
        save(db_session, admins[0], tournament, changed)
    with pytest.raises(ConductionConflictError, match="stale_revision") as error:
        start(db_session, admins[0], tournament, 1, "new")
    assert error.value.current_revision == 2
    accepted_start = start(db_session, admins[0], tournament, 2)
    assert start(db_session, admins[0], tournament, 2) == accepted_start
    with pytest.raises(ConductionConflictError, match="idempotency_key_reused"):
        start(db_session, admins[0], tournament, 3)
    assert len(db_session.scalars(select(ConductionMutationReceipt)).all()) == 3


def test_invalid_missing_and_unauthorized_requests_leave_no_state(db_session, admins, tournaments, monomachia):
    first = tournaments[0]
    nonadmin = User(id=uuid4(), app_metadata={"karlbruder_role": "guild_member"})
    with pytest.raises(RegistrationNotAllowedError):
        save(db_session, nonadmin, first, monomachia)
    with pytest.raises(RegistrationNotAllowedError):
        read_conduction(db_session, nonadmin, first)
    with pytest.raises(RegistrationResourceNotFoundError):
        start(db_session, admins[0], -1, 0)
    with pytest.raises(ConductionConflictError, match="configuration_required"):
        start(db_session, admins[0], first, 0)
    with pytest.raises(ValidationError):
        save(db_session, admins[0], first, {})
    assert read_conduction(db_session, admins[0], first)["revision"] == 0
    assert db_session.scalar(select(ConductionMutationReceipt)) is None


def test_foreign_version_cannot_be_attached_to_another_conduction(db_session, admins, tournaments, monomachia):
    first = save(db_session, admins[0], tournaments[0], monomachia)
    save(db_session, admins[0], tournaments[1], monomachia)
    second = db_session.scalar(select(TournamentConduction).where(TournamentConduction.tournament_id == tournaments[1]))
    with pytest.raises(IntegrityError):
        with db_session.begin_nested():
            second.bound_version_id = first["draft"]["id"]
            db_session.flush()


@pytest.fixture
def committed_tournament(migrated_database):
    with Session(migrated_database) as session:
        row = Tournament(name="Race", slug=f"conduction-race-{uuid4().hex}",
                         starts_at=datetime(2027, 1, 1, tzinfo=UTC), is_internal=False)
        session.add(row)
        session.commit()
        tournament_id = row.id
    yield migrated_database, tournament_id
    with Session(migrated_database) as session:
        conduction = session.scalar(select(TournamentConduction).where(TournamentConduction.tournament_id == tournament_id))
        if conduction:
            session.execute(delete(ConductionMutationReceipt).where(ConductionMutationReceipt.conduction_id == conduction.id))
            session.execute(update(TournamentConduction).where(TournamentConduction.id == conduction.id)
                            .values(draft_version_id=None, bound_version_id=None))
            session.execute(delete(ConductionConfigVersion).where(ConductionConfigVersion.conduction_id == conduction.id))
            session.delete(conduction)
            session.flush()
        session.execute(delete(Tournament).where(Tournament.id == tournament_id))
        session.commit()


@pytest.mark.parametrize("race", ["first_save", "duplicate", "edit_start", "start_edit", "start_start"])
def test_concurrent_mutations_serialize_and_do_not_duplicate(committed_tournament, admins, monomachia, race):
    engine, tournament_id = committed_tournament
    if race in ("edit_start", "start_edit", "start_start"):
        with Session(engine) as session:
            save(session, admins[0], tournament_id, monomachia)
    entered, release = Event(), Event()

    def first():
        with Session(engine) as session:
            @event.listens_for(session, "before_commit")
            def pause(_session):
                entered.set()
                assert release.wait(10)
            if race == "edit_start":
                return save(session, admins[0], tournament_id, monomachia, 1, "edit")
            if race in ("start_edit", "start_start"):
                return start(session, admins[0], tournament_id, 1, "first-start")
            return save(session, admins[0], tournament_id, monomachia)

    def competing():
        with Session(engine) as session:
            if race == "duplicate":
                return save(session, admins[0], tournament_id, monomachia)
            if race == "first_save":
                return save(session, admins[1], tournament_id, monomachia, 0, "other")
            if race == "start_edit":
                return save(session, admins[1], tournament_id, monomachia, 1, "other-edit")
            return start(session, admins[1], tournament_id, 1, "other-start")

    with ThreadPoolExecutor(max_workers=2) as pool:
        first_future = pool.submit(first)
        try:
            assert entered.wait(10)
            competing_future = pool.submit(competing)
            with pytest.raises(TimeoutError):
                competing_future.result(timeout=0.3)
        finally:
            release.set()
        first_result = first_future.result(timeout=10)
        if race == "duplicate":
            assert competing_future.result(timeout=10) == first_result
        else:
            with pytest.raises(ConductionConflictError, match="stale_revision"):
                competing_future.result(timeout=10)
    with Session(engine) as session:
        assert len(session.scalars(select(ConductionMutationReceipt)).all()) == (2 if race in ("edit_start", "start_edit", "start_start") else 1)
        assert len(session.scalars(select(ConductionConfigVersion)).all()) == (2 if race == "edit_start" else 1)


def test_retry_after_lost_commit_acknowledgement_returns_accepted_snapshot(committed_tournament, admins, monomachia):
    engine, tournament_id = committed_tournament

    class UnacknowledgedCommit(Session):
        def commit(self):
            super().commit()
            raise OSError("acknowledgement lost")

    with UnacknowledgedCommit(engine) as session:
        with pytest.raises(OSError, match="acknowledgement lost"):
            save(session, admins[0], tournament_id, monomachia)
    with Session(engine) as session:
        result = save(session, admins[0], tournament_id, monomachia)
        assert result["revision"] == 1
        assert len(session.scalars(select(ConductionConfigVersion)).all()) == 1


def test_failed_commit_rolls_back_version_and_receipt_and_retry_can_execute(committed_tournament, admins, monomachia):
    engine, tournament_id = committed_tournament
    with Session(engine) as session:
        @event.listens_for(session, "before_commit")
        def fail(_session):
            raise OSError("commit failed")

        with pytest.raises(OSError, match="commit failed"):
            save(session, admins[0], tournament_id, monomachia)
    with Session(engine) as session:
        assert read_conduction(session, admins[0], tournament_id)["revision"] == 0
        assert session.scalar(select(ConductionMutationReceipt)) is None
        assert save(session, admins[0], tournament_id, monomachia)["revision"] == 1


def test_start_revalidates_persisted_draft_and_rolls_back_invalid_start(db_session, admins, tournaments, monomachia):
    tournament_id = tournaments[0]
    saved = save(db_session, admins[0], tournament_id, monomachia)
    version = db_session.get(ConductionConfigVersion, saved["draft"]["id"])
    version.configuration = {}
    db_session.commit()
    with pytest.raises(ValidationError):
        start(db_session, admins[0], tournament_id)
    current = read_conduction(db_session, admins[0], tournament_id)
    assert current["state"] == "preparing" and current["revision"] == 1 and current["bound"] is None
    assert len(db_session.scalars(select(ConductionMutationReceipt)).all()) == 1
