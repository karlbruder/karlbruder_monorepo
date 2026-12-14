"""Atomic draft and start workflows for tournament sporting policies."""

import hashlib
import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.tournaments.conduction_schemas import ConductionConfiguration
from app.tournaments.exceptions import ConductionConflictError, RegistrationNotAllowedError, RegistrationResourceNotFoundError
from app.tournaments.models import (
    ConductionConfigVersion,
    ConductionMutationReceipt,
    Tournament,
    TournamentConduction,
)


def _require_admin(actor: User) -> None:
    if get_application_role(actor) != "admin":
        raise RegistrationNotAllowedError("Guild staff access is required")


def _snapshot(session: Session, tournament_id: int, conduction: TournamentConduction | None) -> dict:
    if conduction is None:
        return {"tournament_id": tournament_id, "state": "preparing", "revision": 0,
                "draft": None, "bound": None}

    def version_data(version_id):
        if version_id is None:
            return None
        version = session.get(ConductionConfigVersion, version_id)
        return {"id": version.id, "version": version.version, "configuration": version.configuration}

    return {"tournament_id": tournament_id, "state": conduction.state, "revision": conduction.revision,
            "draft": version_data(conduction.draft_version_id),
            "bound": version_data(conduction.bound_version_id)}


def read_conduction(session: Session, actor: User, tournament_id: int) -> dict:
    _require_admin(actor)
    if session.get(Tournament, tournament_id) is None:
        raise RegistrationResourceNotFoundError("Tournament not found")
    conduction = session.scalar(select(TournamentConduction).where(TournamentConduction.tournament_id == tournament_id))
    return _snapshot(session, tournament_id, conduction)


def _mutate(session: Session, actor: User, tournament_id: int, *, operation: str,
            expected_revision: int, idempotency_key: str, payload: dict | None) -> dict:
    _require_admin(actor)
    if not isinstance(expected_revision, int) or isinstance(expected_revision, bool) or expected_revision < 0:
        raise ValueError("expected revision must be a nonnegative integer")
    if not isinstance(idempotency_key, str) or not idempotency_key.strip() or len(idempotency_key) > 200:
        raise ValueError("idempotency key must contain 1 to 200 characters")
    scope = f"{operation}:{tournament_id}"
    request = {"method": "PUT" if operation == "configuration" else "POST",
               "resource": scope, "body": payload, "if_match": expected_revision}
    request_hash = hashlib.sha256(json.dumps(request, sort_keys=True, separators=(",", ":"),
                                             ensure_ascii=False, allow_nan=False).encode("utf-8")).hexdigest()
    try:
        tournament = session.scalar(select(Tournament).where(Tournament.id == tournament_id)
                                    .with_for_update().execution_options(populate_existing=True))
        if tournament is None:
            raise RegistrationResourceNotFoundError("Tournament not found")
        conduction = session.scalar(select(TournamentConduction)
                                    .where(TournamentConduction.tournament_id == tournament_id)
                                    .with_for_update().execution_options(populate_existing=True))
        receipt = session.scalar(select(ConductionMutationReceipt).where(
            ConductionMutationReceipt.actor_subject == actor.id,
            ConductionMutationReceipt.operation_scope == scope,
            ConductionMutationReceipt.idempotency_key == idempotency_key,
        ))
        if receipt is not None:
            if receipt.request_hash != request_hash:
                raise ConductionConflictError("idempotency_key_reused")
            result = receipt.response
            session.commit()
            return result
        revision = conduction.revision if conduction is not None else 0
        if revision != expected_revision:
            raise ConductionConflictError("stale_revision", revision)
        if conduction is not None and conduction.state != "preparing":
            raise ConductionConflictError("configuration_locked")
        if operation == "configuration":
            configuration = ConductionConfiguration.model_validate(payload).model_dump(mode="json")
            if conduction is None:
                conduction = TournamentConduction(tournament_id=tournament_id, state="preparing", revision=0)
                session.add(conduction)
                session.flush()
            version = ConductionConfigVersion(conduction_id=conduction.id, version=conduction.revision + 1,
                                               configuration=configuration, created_by=actor.id)
            session.add(version)
            session.flush()
            conduction.draft_version_id = version.id
        else:
            if conduction is None or conduction.draft_version_id is None:
                raise ConductionConflictError("configuration_required")
            version = session.get(ConductionConfigVersion, conduction.draft_version_id)
            ConductionConfiguration.model_validate(version.configuration)
            conduction.bound_version_id = version.id
            conduction.state = "running"
        conduction.revision += 1
        session.flush()
        result = _snapshot(session, tournament_id, conduction)
        session.add(ConductionMutationReceipt(conduction_id=conduction.id, actor_subject=actor.id,
            operation_scope=scope, idempotency_key=idempotency_key, request_hash=request_hash, response=result))
        session.commit()
        return result
    except Exception:
        session.rollback()
        raise


def replace_conduction_configuration(session: Session, actor: User, tournament_id: int,
                                     configuration: dict, *, expected_revision: int,
                                     idempotency_key: str) -> dict:
    return _mutate(session, actor, tournament_id, operation="configuration", expected_revision=expected_revision,
                   idempotency_key=idempotency_key, payload=configuration)


def start_conduction(session: Session, actor: User, tournament_id: int, *, expected_revision: int,
                     idempotency_key: str) -> dict:
    return _mutate(session, actor, tournament_id, operation="start", expected_revision=expected_revision,
                   idempotency_key=idempotency_key, payload=None)
