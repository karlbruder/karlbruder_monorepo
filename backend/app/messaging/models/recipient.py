"""An announcement recipient and its transport outcome."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class MessageRecipient(BaseModel):
    __tablename__ = "message_recipients"
    __table_args__ = {"schema": "public"}

    message_id: Mapped[int] = mapped_column(ForeignKey("public.messages.id", ondelete="RESTRICT"), nullable=False, index=True)
    registration_id: Mapped[int] = mapped_column(nullable=False)
    registration_number: Mapped[str] = mapped_column(String(50), nullable=False)
    user_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    destination: Mapped[str | None] = mapped_column(String(320))
    outcome: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    attempted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
