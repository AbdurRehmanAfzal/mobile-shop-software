"""Devices (one row per physical phone, forever), their append-only events and accessory bundle."""

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, ShopScoped, Timestamped, UUIDPk, utcnow
from app.modules.devices.state import DeviceCondition, DeviceStatus, PtaStatus, VerificationStatus


class Device(UUIDPk, ShopScoped, Timestamped, Base):
    __tablename__ = "devices"
    __table_args__ = (
        UniqueConstraint("shop_id", "imei1", name="uq_devices_shop_imei1"),
        UniqueConstraint("shop_id", "barcode", name="uq_devices_shop_barcode"),
        Index("ix_devices_shop_status", "shop_id", "status"),
    )

    imei1: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    imei2: Mapped[str | None] = mapped_column(String(20), index=True)
    serial: Mapped[str | None] = mapped_column(String(60))
    # owner addendum 4 (2026-10-31): the shop's own barcode for this unit (made with the purchase,
    # never changed), the type it was printed in, and a maker's code scanned from the box
    barcode: Mapped[str | None] = mapped_column(String(64), index=True)
    barcode_type: Mapped[str | None] = mapped_column(String(12))
    manufacturer_code: Mapped[str | None] = mapped_column(String(64), index=True)
    # phone | tablet | watch (owner 2026-10-28: tablets and smart watches are sold one by one too)
    category: Mapped[str] = mapped_column(
        String(10), nullable=False, default="phone", server_default="phone"
    )
    # tablets and watches (owner 2026-10-28): does it take a SIM (then it has an IMEI and a PTA
    # status), a watch's case size, and the battery health a used one is bought and sold by
    cellular: Mapped[bool | None] = mapped_column()
    size_mm: Mapped[int | None] = mapped_column(Integer)
    battery_health: Mapped[int | None] = mapped_column(Integer)
    # owner 2026-11-09 (ADR-055): an Apple unit's region code (LL/A, ZA/A, CH/A ...) and its SIM
    # setup (a key of types.SIM_TYPES, or the shop's own words)
    region_code: Mapped[str | None] = mapped_column(String(12))
    # how many times the battery was charged through (iPhone: Settings → General → About)
    battery_cycles: Mapped[int | None] = mapped_column(Integer)
    sim_type: Mapped[str | None] = mapped_column(String(30))
    # owner 2026-11-13 (ADR-070): carrier (SIM) lock — "unlocked" or "locked" with the carrier;
    # for information only, it never stops a sale (unlike the lock checks)
    sim_lock: Mapped[str | None] = mapped_column(String(10))
    sim_lock_carrier: Mapped[str | None] = mapped_column(String(40))
    # owner 2026-11-10 (ADR-060): the shelf it sits on, and a hold for one customer (the unit stays
    # in stock; only that customer can buy it until it is released)
    location: Mapped[str | None] = mapped_column(String(60))
    reserved_party_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    reserved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reserved_until: Mapped[date | None] = mapped_column(Date)
    reserved_note: Mapped[str | None] = mapped_column(String(200))
    reserved_by: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    # owner addendum 6 (2026-10-31, docs/26): a used unit's grade, RAM (a variant like storage),
    # who gives the warranty, the spec sheet, and the lock checks a used unit was bought with
    grade: Mapped[str | None] = mapped_column(String(20))
    ram_gb: Mapped[int | None] = mapped_column(Integer)
    warranty_by: Mapped[str | None] = mapped_column(String(10))  # shop | supplier | brand
    specs: Mapped[dict | None] = mapped_column(JSON)
    # owner 2026-11-12 (ADR-066): what is wrong with a faulty unit (keys from types.FAULTS or the
    # shop's own words); set by "marked_faulty", cleared by "faulty_cleared"
    faults: Mapped[list | None] = mapped_column(JSON)
    # owner 2026-11-15 (ADR-085): bought locked (iCloud / Google FRP) — for parts or sold as it is;
    # icloud | google | other, None = a normal phone
    lock_type: Mapped[str | None] = mapped_column(String(10))
    lock_checks: Mapped[dict | None] = mapped_column(
        JSON
    )  # {activation|frp|account|paired|carrier: cleared|not_cleared|na}
    lock_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    lock_checked_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    brand_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("brands.id", ondelete="RESTRICT"), nullable=False
    )
    model_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("models.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    storage_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("storages.id", ondelete="SET NULL")
    )
    colour_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("colours.id", ondelete="SET NULL")
    )
    condition: Mapped[str] = mapped_column(String(20), nullable=False, default=DeviceCondition.USED)
    # ADR-179: its PTA tax is paid (said at purchase, or by a "PTA tax" expense); NULL = not said
    pta_tax_paid: Mapped[bool | None] = mapped_column(Boolean)
    pta_status: Mapped[str] = mapped_column(String(20), nullable=False, default=PtaStatus.UNKNOWN)
    sim_time_months: Mapped[int | None] = mapped_column(Integer)
    warranty_months: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    warranty_start: Mapped[date | None] = mapped_column(Date)
    patch_details: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
    photos: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)

    # ---- projection of the event log (written only by apply_event) ----
    status: Mapped[str] = mapped_column(String(40), nullable=False, default=DeviceStatus.IN_STOCK)
    current_party_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("parties.id", ondelete="SET NULL")
    )
    verification_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=VerificationStatus.NOT_REQUIRED
    )
    cost_price: Mapped[Decimal | None] = mapped_column()
    asking_price: Mapped[Decimal | None] = mapped_column()
    cycle_no: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    first_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    last_event_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    event_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    events: Mapped[list["DeviceEvent"]] = relationship(
        back_populates="device", order_by="DeviceEvent.seq", cascade="all, delete-orphan"
    )
    accessories: Mapped[list["DeviceAccessoryItem"]] = relationship(
        back_populates="device", cascade="all, delete-orphan"
    )


class DeviceEvent(UUIDPk, ShopScoped, Base):
    __tablename__ = "device_events"
    __table_args__ = (
        UniqueConstraint("device_id", "seq", name="uq_device_events_seq"),
        Index("ix_device_events_shop_type_at", "shop_id", "type", "at"),
    )

    device_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("devices.id", ondelete="CASCADE"), nullable=False, index=True
    )
    seq: Mapped[int] = mapped_column(Integer, nullable=False)
    type: Mapped[str] = mapped_column(String(30), nullable=False)
    status_after: Mapped[str] = mapped_column(String(40), nullable=False)
    party_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("parties.id", ondelete="SET NULL"), index=True
    )
    amount: Mapped[Decimal | None] = mapped_column()
    ledger_group_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("ledger_groups.id", ondelete="SET NULL")
    )
    document_type: Mapped[str | None] = mapped_column(String(40))
    document_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    data: Mapped[dict | None] = mapped_column(JSON)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    device: Mapped[Device] = relationship(back_populates="events")


class DeviceAccessoryItem(UUIDPk, Base):
    """What came with / goes with a device (FR-ACC-02, FR-ACC-03)."""

    __tablename__ = "device_accessory_items"

    device_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("devices.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(
        String(20), nullable=False
    )  # box|charger|cable|earphones|airpods|other
    label: Mapped[str | None] = mapped_column(String(80))  # for "other"
    came_with: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    condition: Mapped[str | None] = mapped_column(String(40))
    pending_from: Mapped[str] = mapped_column(
        String(10), default="none", nullable=False
    )  # none|vendor|shop
    expected_at: Mapped[date | None] = mapped_column(Date)
    delivered_at: Mapped[date | None] = mapped_column(Date)
    given_at_sale: Mapped[bool | None] = mapped_column(Boolean)
    promised_to_customer_at: Mapped[date | None] = mapped_column(Date)
    notes: Mapped[str | None] = mapped_column(String(200))

    device: Mapped[Device] = relationship(back_populates="accessories")
