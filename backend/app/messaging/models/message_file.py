"""Private upload used by an announcement."""

from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db.base import BaseModel
from app.core.files.models import StoredFile


class MessageFile(BaseModel):
    __tablename__ = "message_files"
    __table_args__ = (
        CheckConstraint("kind IN ('inline', 'attachment')", name="ck_message_files_kind"),
        {"schema": "public"},
    )

    message_id: Mapped[int | None] = mapped_column(
        ForeignKey("public.messages.id", ondelete="RESTRICT")
    )
    file_id: Mapped[int] = mapped_column(
        ForeignKey("public.stored_files.id", ondelete="RESTRICT"), unique=True
    )
    author_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    sha256: Mapped[str | None] = mapped_column(String(64))

    file: Mapped[StoredFile] = relationship()

    @property
    def cid(self) -> str | None:
        return f"messaging-{self.id}@karlbruder.com" if self.kind == "inline" else None
