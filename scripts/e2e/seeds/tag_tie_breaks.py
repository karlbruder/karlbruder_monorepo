"""Seed isolated tagged registrations for tie-break resolution journeys."""

from datetime import UTC, datetime, timedelta, timezone
from decimal import Decimal

from app.auth.models import User
from app.karlmart.catalog.models import Price, Product
from app.tournaments.models import (
    RegistrationTag,
    TournamentPaymentSettings,
    TournamentTag,
)
from app.tournaments.registrations.schemas import RegistrationCreate
from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
from app.tournaments.registrations.services.discipline_entries import allocate_discipline_entry_seats
from app.tournaments.registrations.services.registration_acceptances import (
    build_registration_acceptance_content,
    calculate_registration_acceptance_digest,
)
from app.tournaments.registrations.services.tournament_registrations import (
    create_tournament_registration,
)
from seeds.disciplines import seed_offering, seed_tournament


def seed_tag_tie_breaks(session, accounts):
    now = datetime.now(UTC)
    today = now.astimezone(timezone(timedelta(hours=-3))).date()
    fixtures = {}
    for scenario in ("repeat", "manual"):
        event = seed_tournament(
            session,
            name=f"E2E Tag Tie {scenario}",
            slug=f"e2e-tag-tie-{scenario}",
            starts_at=now + timedelta(days=30),
            registration_opens_on=today - timedelta(days=1),
            registration_closes_on=today + timedelta(days=10),
            competitor_capacity=4,
            location="Fixture venue",
        )
        replace_bracket_settings(
            session,
            event,
            {
                "qualification_format": "swiss",
                "finals_format": "none",
                "disciplines": [
                    {
                        "discipline": "longsword",
                        "competitor_capacity": 4,
                        "points": {"limbs": 1, "torso": 2, "head": 3},
                        "match_time_limit_seconds": 120,
                    }
                ],
            },
        )
        product = Product(
            name=f"Tag tie entry {scenario}", description="Synthetic entry"
        )
        session.add(product)
        session.flush()
        offering = seed_offering(session, tournament_id=event.id, product_id=product.id)
        price = Price(product_id=product.id, amount=Decimal("100.00"))
        tag = TournamentTag(
            tournament_id=event.id,
            name="Veteran fixture",
            eligibility_description="Synthetic tag",
        )
        session.add_all(
            [
                price,
                tag,
                TournamentPaymentSettings(
                    tournament_id=event.id, pix_key="fixture@example.test"
                ),
            ]
        )
        session.commit()
        registrations = []
        for index, account_name in enumerate(
            ("tag-tie-a", "tag-tie-b", "tag-tie-c", "tag-tie-d")
        ):
            account = accounts[account_name]
            user = User(
                id=account["id"],
                email=account["email"],
                app_metadata={"karlbruder_role": "regular_user"},
            )
            payload = RegistrationCreate(
                tournament_product_id=offering.id,
                price_id=price.id,
                acceptance_language="pt",
                acceptance_token=calculate_registration_acceptance_digest(
                    build_registration_acceptance_content(event, "pt")
                ),
                full_name=f"Tag athlete {index}",
                birth_date="2000-01-01",
                identity_document_type="passport",
                identity_document_number=f"E2E-TAG-{scenario}-{index}",
                email=user.email,
                phone="+55 11 0000-0000",
                city="Fixture City",
                country="Brazil",
                hema_experience_description="3 years",
                previous_tournament_count=0,
                emergency_contact_name="Fixture Contact",
                emergency_contact_phone="+55 11 0000-0001",
                declares_truthful_information=True,
                declares_has_required_equipment=True,
                declares_physically_fit=True,
                accepts_rules=True,
                accepts_data_processing=True,
                acknowledges_inherent_risks=True,
                accepts_cancellation_policy=True,
            )
            registration = create_tournament_registration(
                session, event.id, user, payload, "127.0.0.1"
            )
            allocate_discipline_entry_seats(session, registration)
            if index < 3:
                session.add(
                    RegistrationTag(
                        tournament_id=event.id,
                        registration_id=registration.id,
                        tag_id=tag.id,
                    )
                )
            session.commit()
            registrations.append(registration.id)
        fixtures[scenario] = {
            "tournament_id": event.id,
            "pass_id": offering.id,
            "registration_ids": registrations,
        }
    return fixtures
