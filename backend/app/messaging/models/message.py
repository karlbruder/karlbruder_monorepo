"""A confirmed announcement and its immutable content."""

from uuid import UUID

from sqlalchemy import ForeignKey, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class Message(BaseModel):
    __tablename__ = "messages"
    __table_args__ = {"schema": "public"}

    confirmation_key: Mapped[str] = mapped_column(String(36), nullable=False, unique=True)
    tournament_id: Mapped[int] = mapped_column(ForeignKey("public.tournaments.id", ondelete="RESTRICT"), nullable=False)
    author_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    sender: Mapped[str] = mapped_column(String(320), nullable=False)
    subject: Mapped[str] = mapped_column(Text, nullable=False)
    body_text: Mapped[str] = mapped_column(Text, nullable=False)
    body_html: Mapped[str] = mapped_column(Text, nullable=False)
