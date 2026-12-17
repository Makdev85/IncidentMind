from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


class Incident(Base):
    __tablename__ = "incidents"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str]
    description: Mapped[str]
    services: Mapped[list[str]] = mapped_column(JSONB)
    severity: Mapped[str]
    logs: Mapped[str]
    status: Mapped[str] = mapped_column(default="Open")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    root_cause: Mapped[str | None]
    failed_attempts: Mapped[str | None]
    resolution: Mapped[str | None]
    retained: Mapped[bool] = mapped_column(default=False)
    investigations: Mapped[list["Investigation"]] = relationship(
        order_by="Investigation.id.desc()", lazy="raise"
    )


class Investigation(Base):
    __tablename__ = "investigations"

    id: Mapped[int] = mapped_column(primary_key=True)
    incident_id: Mapped[int] = mapped_column(ForeignKey("incidents.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    memories: Mapped[list[dict]] = mapped_column(JSONB)
    analysis: Mapped[dict | None] = mapped_column(JSONB)
    warnings: Mapped[list[str]] = mapped_column(JSONB)
