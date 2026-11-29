"""The owner's security PIN and what it locks (owner 2026-11-27, ADR-147). One row per shop that
set a PIN; a shop without a row is not locked anywhere. The PIN is kept only as a bcrypt hash;
wrong tries and the wait after five of them live here too, so a restart does not forget them."""

import uuid
from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, utcnow


class ShopPrivacy(Base):
    __tablename__ = "shop_privacy"

    shop_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("shops.id", ondelete="CASCADE"), primary_key=True
    )
    pin_hash: Mapped[str | None] = mapped_column(String(100))
    # {"profit": true, "ledger": true, …}: the areas the PIN locks (service.AREAS)
    areas: Mapped[dict | None] = mapped_column(JSON)
    # how long one unlock lasts
    timeout_min: Mapped[int] = mapped_column(Integer, nullable=False, default=5, server_default="5")
    fails: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # raised whenever the PIN changes: an unlock made with the old PIN stops counting
    pin_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
