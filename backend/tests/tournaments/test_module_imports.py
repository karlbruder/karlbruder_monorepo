from importlib import import_module
import subprocess
import sys

import pytest


@pytest.mark.parametrize(
    "module_name",
    [
        "app.tournaments.brackets",
        "app.tournaments.brackets.action_handlers",
        "app.tournaments.brackets.action_handlers.participants",
        "app.tournaments.brackets.action_handlers.rounds_and_matches",
        "app.tournaments.brackets.arena_allocation",
        "app.tournaments.brackets.bracket_errors",
        "app.tournaments.brackets.club_names",
        "app.tournaments.brackets.competition_actions",
        "app.tournaments.brackets.competition_eligibility",
        "app.tournaments.brackets.competition_store",
        "app.tournaments.brackets.competition_views",
        "app.tournaments.brackets.matches",
        "app.tournaments.brackets.matches.penalties",
        "app.tournaments.brackets.matches.penalty_effects",
        "app.tournaments.brackets.matches.scoring",
        "app.tournaments.brackets.models",
        "app.tournaments.brackets.pairing",
        "app.tournaments.brackets.pairing.audit_schema",
        "app.tournaments.brackets.pairing.monomachia",
        "app.tournaments.brackets.pairing.swiss",
        "app.tournaments.brackets.phases",
        "app.tournaments.brackets.phases.finals",
        "app.tournaments.brackets.phases.qualification",
        "app.tournaments.brackets.phases.qualification_pairings",
        "app.tournaments.brackets.phases.tie_break_calculations",
        "app.tournaments.brackets.phases.tie_break_sets",
        "app.tournaments.brackets.phases.tie_breaks",
        "app.tournaments.brackets.roster",
        "app.tournaments.brackets.roster.participants",
        "app.tournaments.brackets.roster.registrations",
        "app.tournaments.brackets.schemas",
        "app.tournaments.brackets.standings",
        "app.tournaments.brackets.state",
        "app.tournaments.configuration.bracket_settings",
        "app.tournaments.configuration.catalog",
        "app.tournaments.configuration.models",
        "app.tournaments.configuration.slugs",
        "app.tournaments.configuration.schemas",
        "app.tournaments.configuration.tournament_administration",
        "app.tournaments.configuration.tournament_cover",
        "app.tournaments.configuration.tournament_documents",
        "app.tournaments.configuration.tournament_local_dates",
        "app.tournaments.configuration.tournament_schemas",
        "app.tournaments.configuration.tournament_tags",
        "app.tournaments.document_uploads",
        "app.tournaments.notifications",
        "app.tournaments.schemas",
        "app.tournaments.offerings.models",
        "app.tournaments.offerings.discipline_configuration",
        "app.tournaments.offerings.schemas",
        "app.tournaments.offerings.services",
        "app.tournaments.payments.models",
        "app.tournaments.payments.schemas",
        "app.tournaments.payments.registration_payments",
        "app.tournaments.payments.payment_proof_reviews",
        "app.tournaments.payments.payment_review_notifications",
        "app.tournaments.payments.tournament_payment_settings",
        "app.tournaments.registrations.models",
        "app.tournaments.registrations.models.tournament_registration",
        "app.tournaments.models",
        "app.tournaments.registrations.capacity",
        "app.tournaments.registrations.discipline_entries",
        "app.tournaments.registrations.exceptions",
        "app.tournaments.registrations.messaging_recipients",
        "app.tournaments.registrations.registration_acceptances",
        "app.tournaments.registrations.registration_cancellations",
        "app.tournaments.registrations.registration_documents",
        "app.tournaments.registrations.registration_numbers",
        "app.tournaments.registrations.registration_summary",
        "app.tournaments.registrations.registration_upgrades",
        "app.tournaments.registrations.schemas",
        "app.tournaments.registrations.tournament_registrations",
        "app.tournaments.registrations.waitlist",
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


def test_bracket_engine_and_penalties_share_competition_error():
    from app.tournaments.brackets import bracket_errors
    from app.tournaments.brackets.matches import penalties
    from app.tournaments.brackets.phases import qualification_pairings
    from app.tournaments.routers import bracket_competition

    assert issubclass(
        qualification_pairings.PairingAuthorizationRequired, bracket_errors.CompetitionError
    )
    assert (
        bracket_competition.PairingAuthorizationRequired
        is qualification_pairings.PairingAuthorizationRequired
    )
    assert bracket_competition.CompetitionError is bracket_errors.CompetitionError
    assert penalties.CompetitionError is bracket_errors.CompetitionError
