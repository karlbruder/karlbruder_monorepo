from importlib import import_module
import subprocess
import sys

import pytest


@pytest.mark.parametrize(
    "module_name",
    [
        "app.tournaments.brackets",
        "app.tournaments.brackets.services.arena_allocation",
        "app.tournaments.brackets.exceptions",
        "app.tournaments.brackets.services",
        "app.tournaments.brackets.services.club_names",
        "app.tournaments.brackets.services.publication",
        "app.tournaments.brackets.services.roster.eligibility",
        "app.tournaments.brackets.services.matches.walkovers",
        "app.tournaments.brackets.services.phases.invalidation",
        "app.tournaments.brackets.services.store",
        "app.tournaments.brackets.services.views",
        "app.tournaments.brackets.services.matches",
        "app.tournaments.brackets.services.matches.penalties",
        "app.tournaments.brackets.services.matches.penalty_effects",
        "app.tournaments.brackets.services.matches.changes",
        "app.tournaments.brackets.services.matches.scoring",
        "app.tournaments.brackets.models",
        "app.tournaments.brackets.services.pairing",
        "app.tournaments.brackets.schemas.pairing_audit",
        "app.tournaments.brackets.schemas.brackets",
        "app.tournaments.brackets.schemas.matches",
        "app.tournaments.brackets.schemas.penalties",
        "app.tournaments.brackets.schemas.revisions",
        "app.tournaments.brackets.schemas.rounds",
        "app.tournaments.brackets.services.pairing.monomachia",
        "app.tournaments.brackets.services.pairing.swiss",
        "app.tournaments.brackets.services.phases",
        "app.tournaments.brackets.services.phases.finals",
        "app.tournaments.brackets.services.phases.qualification",
        "app.tournaments.brackets.services.phases.qualification_pairings",
        "app.tournaments.brackets.services.phases.tie_break_calculations",
        "app.tournaments.brackets.services.phases.tie_break_sets",
        "app.tournaments.brackets.services.phases.tie_breaks",
        "app.tournaments.brackets.services.roster",
        "app.tournaments.brackets.services.roster.changes",
        "app.tournaments.brackets.services.changes",
        "app.tournaments.brackets.services.resources",
        "app.tournaments.brackets.services.rounds",
        "app.tournaments.brackets.services.phases.changes",
        "app.tournaments.brackets.services.phases.round_changes",
        "app.tournaments.brackets.services.roster.competitors",
        "app.tournaments.brackets.services.roster.registrations",
        "app.tournaments.brackets.schemas.competitors",
        "app.tournaments.brackets.services.standings",
        "app.tournaments.brackets.services.state",
        "app.tournaments.configuration.services.bracket_settings",
        "app.tournaments.configuration.services.catalog",
        "app.tournaments.configuration.models",
        "app.tournaments.configuration.services.slugs",
        "app.tournaments.configuration.schemas.bracket_settings",
        "app.tournaments.configuration.services.tournament_administration",
        "app.tournaments.configuration.services.tournament_cover",
        "app.tournaments.configuration.services.tournament_documents",
        "app.tournaments.configuration.services.tournament_local_dates",
        "app.tournaments.configuration.schemas.tournaments",
        "app.tournaments.configuration.services.tournament_tags",
        "app.tournaments.services.document_uploads",
        "app.tournaments.services.notifications",
        "app.tournaments.schemas",
        "app.tournaments.offerings.models",
        "app.tournaments.offerings.services.discipline_configuration",
        "app.tournaments.offerings.schemas",
        "app.tournaments.offerings.services.tournament_products",
        "app.tournaments.payments.models",
        "app.tournaments.payments.schemas",
        "app.tournaments.payments.services.registration_payments",
        "app.tournaments.payments.services.payment_proof_reviews",
        "app.tournaments.payments.services.payment_review_notifications",
        "app.tournaments.payments.services.tournament_payment_settings",
        "app.tournaments.registrations.models",
        "app.tournaments.registrations.models.tournament_registration",
        "app.tournaments.models",
        "app.tournaments.registrations.services.capacity",
        "app.tournaments.registrations.services.discipline_entries",
        "app.tournaments.registrations.exceptions",
        "app.tournaments.registrations.services.messaging_recipients",
        "app.tournaments.registrations.services.registration_acceptances",
        "app.tournaments.registrations.services.registration_cancellations",
        "app.tournaments.registrations.services.registration_documents",
        "app.tournaments.registrations.services.registration_numbers",
        "app.tournaments.registrations.services.registration_summary",
        "app.tournaments.registrations.services.registration_upgrades",
        "app.tournaments.registrations.schemas",
        "app.tournaments.registrations.services.tournament_registrations",
        "app.tournaments.registrations.services.waitlist",
    ],
)
def test_tournament_module_imports_without_a_circular_dependency(module_name):
    subprocess.run(
        [sys.executable, "-c", f"import {module_name}"],
        check=True,
    )


@pytest.mark.parametrize(
    "first_module",
    [
        "app.tournaments.models",
        "app.tournaments.brackets.models",
        "app.tournaments.configuration.models",
        "app.tournaments.offerings.models",
        "app.tournaments.payments.models",
        "app.tournaments.registrations.models",
    ],
)
def test_tournament_model_import_orders_configure_all_mappers(first_module):
    subprocess.run(
        [
            sys.executable,
            "-c",
            f"import {first_module}; import app.main; "
            "from sqlalchemy.orm import configure_mappers; configure_mappers()",
        ],
        check=True,
    )


def test_configuration_models_are_available_from_the_tournament_registry():
    from app.tournaments import models
    from app.tournaments.configuration import models as configuration_models

    for model_name in configuration_models.__all__:
        assert getattr(models, model_name) is getattr(configuration_models, model_name)


@pytest.mark.parametrize("owner", ["offerings", "payments", "registrations"])
def test_domain_models_are_available_from_the_tournament_registry(owner):
    from app.tournaments import models

    owner_models = import_module(f"app.tournaments.{owner}.models")
    for model_name in owner_models.__all__:
        assert getattr(models, model_name) is getattr(owner_models, model_name)


def test_bracket_models_are_available_from_the_tournament_registry():
    from app.tournaments import models
    from app.tournaments.brackets import models as bracket_models

    assert set(bracket_models.__all__) == {
        "Bracket",
        "Competitor",
        "Match",
        "MatchExchange",
        "Penalty",
        "Phase",
        "Round",
        "RoundArena",
        "SwissPlanPairing",
        "TieBreak",
        "TieBreakMatch",
        "TieBreakPlacement",
    }
    for model_name in bracket_models.__all__:
        assert getattr(models, model_name) is getattr(bracket_models, model_name)


def test_bracket_engine_and_penalties_share_bracket_error():
    from app.api import exception_handlers
    from app.tournaments.brackets import exceptions
    from app.tournaments.brackets.services.matches import penalties
    from app.tournaments.brackets.services.phases import qualification_pairings

    assert issubclass(
        exceptions.PairingAuthorizationRequired, exceptions.BracketError
    )
    assert (
        exception_handlers.PairingAuthorizationRequired
        is qualification_pairings.PairingAuthorizationRequired
    )
    assert exception_handlers.BracketError is exceptions.BracketError
    assert penalties.fail_input is exceptions.fail_input
    assert issubclass(exceptions.BracketInputError, exceptions.BracketError)
