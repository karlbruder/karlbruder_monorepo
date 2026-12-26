"""Link a tournament offering to each discipline it lets an athlete choose.

This join table keeps eligibility local to the event so tournaments can reuse
the same catalog product with different discipline choices. Several offerings
can also include the same discipline.

For example, a one-discipline pass can offer both longsword and sabre. Two
links describe the choices. The offering limits the athlete to one selection.
TournamentDisciplineEntry records that selection and its seat status.
"""

from sqlalchemy import ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class TournamentProductDiscipline(BaseModel):
    __tablename__ = "tournament_product_disciplines"
    __table_args__ = (
        UniqueConstraint(
            "tournament_product_id",
            "tournament_discipline_id",
            name="uq_offering_discipline",
        ),
        {"schema": "public"},
    )

    tournament_product_id: Mapped[int] = mapped_column(
        ForeignKey("public.tournament_products.id", ondelete="CASCADE")
    )
    tournament_discipline_id: Mapped[int] = mapped_column(
        ForeignKey("public.tournament_disciplines.id", ondelete="CASCADE")
    )
