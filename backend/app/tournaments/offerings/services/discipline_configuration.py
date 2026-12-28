"""Configure the disciplines available through a tournament offering."""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.tournaments.exceptions import RegistrationConflictError
from app.tournaments.configuration.models import Discipline, TournamentDiscipline
from app.tournaments.offerings.models import TournamentProduct, TournamentProductDiscipline
from collections.abc import Sequence


def replace_offering_disciplines(
    session: Session, offering: TournamentProduct, choices: Sequence[str] = (), limit: int = 1
) -> None:
    session.flush()
    session.execute(
        delete(TournamentProductDiscipline).where(
            TournamentProductDiscipline.tournament_product_id == offering.id
        )
    )
    if not offering.consumes_capacity:
        if choices:
            raise RegistrationConflictError(
                "An exempt offering cannot include disciplines."
            )
        offering.max_disciplines_per_registration = 0
        return
    available = dict(
        session.execute(
            select(Discipline.slug, TournamentDiscipline.id)
            .join(
                TournamentDiscipline,
                TournamentDiscipline.discipline_id == Discipline.id,
            )
            .where(TournamentDiscipline.tournament_id == offering.tournament_id)
        ).all()
    )
    selected = list(choices or available)
    if (
        not selected
        or len(set(selected)) != len(selected)
        or not set(selected) <= available.keys()
        or limit > len(selected)
    ):
        raise RegistrationConflictError("Invalid offering disciplines.")
    offering.max_disciplines_per_registration = limit
    session.add_all(
        TournamentProductDiscipline(
            tournament_product_id=offering.id, tournament_discipline_id=available[slug]
        )
        for slug in selected
    )


def load_offering_disciplines(
    session: Session, offering: TournamentProduct
) -> dict[str, TournamentDiscipline]:
    return dict(
        session.execute(
            select(Discipline.slug, TournamentDiscipline)
            .join(
                TournamentDiscipline,
                TournamentDiscipline.discipline_id == Discipline.id,
            )
            .join(
                TournamentProductDiscipline,
                TournamentProductDiscipline.tournament_discipline_id
                == TournamentDiscipline.id,
            )
            .where(
                TournamentProductDiscipline.tournament_product_id == offering.id,
                TournamentDiscipline.tournament_id == offering.tournament_id,
            )
        ).all()
    )
