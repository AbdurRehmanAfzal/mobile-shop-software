import datetime as dt
import uuid
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx, require_cap
from app.modules.devices import service
from app.modules.devices.schemas import (
    AccessoryItemIn,
    AccessoryItemOut,
    DeviceDetailOut,
    DeviceOut,
    DeviceUpdate,
    EventIn,
    EventOut,
    ImeiLookupOut,
    OpeningStockIn,
)
from app.modules.devices.state import DeviceCondition, DeviceStatus, PtaStatus

router = APIRouter(prefix="/api/v1/devices", tags=["devices"])
Transact = Annotated[Ctx, Depends(require_cap(Cap.TRANSACT))]


def _hide_cost(ctx, d: dict) -> dict:
    if not ctx.can(Cap.VIEW_COST):
        d = {**d, "cost_price": None}
    return d


def multi_filters(statuses, brand_ids, conditions, pta_statuses, categories) -> dict:
    """ADR-091: comma-separated tick-box filters (empty ones are left out)"""
    split = lambda s: [x.strip() for x in (s or "").split(",") if x.strip()]
    return {
        "statuses": split(statuses),
        "brand_ids": split(brand_ids),
        "conditions": split(conditions),
        "pta_statuses": split(pta_statuses),
        "categories": split(categories),
    }


@router.get("", response_model=list[DeviceOut])
def list_devices(
    ctx: Ctx,
    db: DB,
    status: DeviceStatus | None = None,
    condition: DeviceCondition | None = None,
    pta_status: PtaStatus | None = None,
    brand_id: uuid.UUID | None = None,
    q: str | None = Query(default=None, min_length=1, max_length=60),
    limit: int = Query(default=100, le=500),
    category: Literal["phone", "tablet", "watch", "laptop"] | None = None,
    model_id: uuid.UUID | None = None,
    storage_id: uuid.UUID | None = None,
    colour_id: uuid.UUID | None = None,
    ram_gb: int | None = None,
    grade: str | None = None,
    price_min: Decimal | None = None,
    price_max: Decimal | None = None,
    age_min: int | None = None,
    lock_unchecked: bool = False,
    sellable: bool = False,
    inspection: bool = False,
    id_pending: bool = False,
    with_faulty: bool = False,
    cost_min: Decimal | None = None,
    cost_max: Decimal | None = None,
    supplier_id: uuid.UUID | None = None,
    reserved: bool = False,
    location: str | None = Query(default=None, max_length=60),
    locked: bool | None = None,
    statuses: str | None = Query(default=None, max_length=300),
    brand_ids: str | None = Query(default=None, max_length=4000),
    conditions: str | None = Query(default=None, max_length=200),
    pta_statuses: str | None = Query(default=None, max_length=200),
    categories: str | None = Query(default=None, max_length=100),
):
    can_cost = ctx.can(Cap.VIEW_COST)
    rows = service.list_devices(
        db,
        ctx.shop_id,
        category=category,
        status=status,
        condition=condition,
        pta_status=pta_status,
        brand_id=brand_id,
        q=q,
        limit=limit,
        model_id=model_id,
        storage_id=storage_id,
        colour_id=colour_id,
        ram_gb=ram_gb,
        grade=grade,
        price_min=price_min,
        price_max=price_max,
        age_min=age_min,
        lock_unchecked=lock_unchecked,
        sellable=sellable,
        with_faulty=with_faulty,
        inspection=inspection,
        id_pending=id_pending,
        # a cost range is a cost: owner / manager only (ignored for staff)
        cost_min=cost_min if can_cost else None,
        cost_max=cost_max if can_cost else None,
        supplier_id=supplier_id,
        reserved=reserved,
        location=location,
        locked=locked,
        multi=multi_filters(statuses, brand_ids, conditions, pta_statuses, categories),
    )
    return [_hide_cost(ctx, r) for r in rows]


@router.get("/stock-status")
def stock_status(
    ctx: Ctx, db: DB, category: Literal["phone", "tablet", "watch", "laptop"] | None = None
):
    """the stock screen's cards (ADR-059): units by status, items low / out, value at cost"""
    from app.modules.units.router import _plain

    return _plain(
        service.stock_status(db, ctx.shop_id, category=category, can_cost=ctx.can(Cap.VIEW_COST))
    )


@router.get("/imei/{imei}", response_model=ImeiLookupOut)
def imei_lookup(imei: str, ctx: Ctx, db: DB):
    res = service.imei_lookup(db, ctx.shop_id, imei)
    if res["device"]:
        res["device"] = _hide_cost(ctx, res["device"])
    return res


@router.post("/opening-stock", response_model=DeviceOut, status_code=201)
def opening_stock(
    data: OpeningStockIn, ctx: Annotated[Ctx, Depends(require_cap(Cap.VIEW_COST))], db: DB
):
    return service.add_opening_stock(db, ctx.shop_id, ctx.id, data)


class OpeningRow(BaseModel):
    device_id: uuid.UUID
    name: str
    category: str
    imei1: str | None
    serial: str | None
    barcode: str | None
    condition: str | None
    status: str
    state: str
    entered_at: dt.datetime
    date: dt.date
    entered_by: str | None
    cost_entered: Decimal | None
    cost_now: Decimal | None
    corrected: bool
    added_cost: Decimal | None
    asking_price: Decimal | None
    can_fix_cost: bool
    can_remove: bool


class OpeningKind(BaseModel):
    category: str
    entries: int
    held: int
    cost: Decimal | None


class OpeningTotals(BaseModel):
    entries: int
    held: int
    sold: int
    left: int
    removed: int
    corrected: int
    cost: Decimal | None
    cost_held: Decimal | None
    by_category: list[OpeningKind]


class OpeningEntries(BaseModel):
    rows: list[OpeningRow]
    more: int
    totals: OpeningTotals


@router.get("/opening-stock/entries", response_model=OpeningEntries)
def opening_entries(
    ctx: Ctx,
    db: DB,
    q: str | None = Query(default=None, max_length=60),
    category: Literal["phone", "tablet", "watch", "laptop"] | None = None,
    state: Literal["held", "sold", "left", "removed"] | None = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    """ADR-168: every unit entered as old stock, with what the filters hold added up (cost only
    with VIEW_COST)"""
    from app.modules.devices import opening

    return opening.entries(
        db,
        ctx.shop_id,
        can_cost=ctx.can(Cap.VIEW_COST),
        q=q,
        category=category,
        state=state,
        date_from=date_from,
        date_to=date_to,
    )


class PriceHintOut(BaseModel):
    basis: str  # exact | condition | model | none
    samples: int
    in_stock_same: int
    stock_asking_low: Decimal | None
    stock_asking_high: Decimal | None
    last: dict | None
    median: Decimal | None
    low: Decimal | None
    high: Decimal | None
    suggested: Decimal | None
    avg_days_to_sell: float | None
    cost_median: Decimal | None


@router.get("/price-hint", response_model=PriceHintOut)
def price_hint(
    ctx: Ctx,
    db: DB,
    model_id: uuid.UUID,
    storage_id: uuid.UUID | None = None,
    condition: str | None = None,
    exclude_device_id: uuid.UUID | None = None,
):
    """What this shop sold the same model for lately (owner 2026-10-30)."""
    from app.modules.devices.pricing import price_hint as hint

    return hint(
        db,
        ctx.shop_id,
        model_id,
        storage_id,
        condition,
        can_cost=ctx.can(Cap.VIEW_COST),
        exclude_device_id=exclude_device_id,
    )


# ---- owner addendum 6: model library, lock checks, reclassification, counted item → unit ----------


class ModelSpecsIn(BaseModel):
    model_number: str | None = Field(default=None, max_length=40)
    ram_gb: int | None = Field(default=None, ge=1, le=64)
    specs: dict | None = None


class LockCheckIn(BaseModel):
    checks: dict[str, str]
    note: str | None = Field(default=None, max_length=200)


class ReclassifyIn(BaseModel):
    device_ids: list[uuid.UUID] = Field(min_length=1, max_length=200)
    to_category: Literal["phone", "tablet", "watch"]
    model_id: uuid.UUID | None = None
    reason: str | None = Field(default=None, max_length=200)


class ConvertIn(BaseModel):
    identity: OpeningStockIn
    cost: Decimal | None = Field(default=None, ge=0)


class LibraryCsvIn(BaseModel):
    csv: str = Field(min_length=1, max_length=2_000_000)


@router.get("/sheet-options")
def sheet_options(ctx: Ctx):
    """the lines a phone's printed details may carry (ADR-114); cost lines only for owner / manager"""
    from app.modules.devices import sheet

    cost = ctx.can(Cap.VIEW_COST)
    return {
        "fields": [f for f in sheet.FIELDS if cost or f not in sheet.COST_FIELDS],
        "default_fields": list(sheet.DEFAULT_FIELDS),
    }


@router.get("/valuation")
def valuation(
    ctx: Ctx,
    db: DB,
    model_id: uuid.UUID,
    storage_id: uuid.UUID | None = None,
    used: bool = True,
):
    """ADR-195: what this shop paid and got for the same model lately — a guide for a trade-in"""
    from app.core.errors import Forbidden
    from app.modules.devices import valuation as val

    if not ctx.can(Cap.VIEW_COST):
        raise Forbidden(code="forbidden")
    return val.guide(db, ctx.shop_id, model_id, storage_id, used)


@router.get("/options")
def options(ctx: Ctx, db: DB):
    """grades, lock keys, spec keys and the shop's device settings (for the forms); the Apple
    region codes and SIM setups, with the ones this shop added itself (ADR-055)"""
    from sqlalchemy import select

    from app.modules.devices import types as dtypes
    from app.modules.devices.models import Device

    def used(col) -> list[str]:
        return sorted(
            v
            for v in db.scalars(
                select(col).where(Device.shop_id == ctx.shop_id, col.is_not(None)).distinct()
            ).all()
            if v
        )

    regions = list(dtypes.REGION_CODES)
    sims = list(dtypes.SIM_TYPES)
    return {
        **dtypes.prefs_for(ctx.shop),
        "lock_keys": list(dtypes.LOCK_KEYS),
        "spec_keys": list(dtypes.SPEC_KEYS),
        "region_codes": regions + [v for v in used(Device.region_code) if v not in regions],
        "sim_types": sims + [v for v in used(Device.sim_type) if v not in sims],
        "faults": list(dtypes.FAULTS)
        + sorted(
            {
                f
                for fl in db.scalars(
                    select(Device.faults).where(
                        Device.shop_id == ctx.shop_id, Device.faults.is_not(None)
                    )
                ).all()
                for f in (fl or [])
                if f not in dtypes.FAULTS
            }
        ),
    }


@router.get("/model-specs/{model_id}")
def get_model_specs(model_id: uuid.UUID, ctx: Ctx, db: DB):
    """the spec sheet that fills the add-device form (global sheet + what the shop learned)"""
    from app.modules.devices import types as dtypes

    return dtypes.model_specs(db, ctx.shop_id, model_id)


@router.put("/model-specs/{model_id}")
def put_model_specs(model_id: uuid.UUID, data: ModelSpecsIn, ctx: Transact, db: DB):
    from app.modules.devices import types as dtypes

    return dtypes.set_model_specs(
        db,
        ctx.shop_id,
        model_id,
        model_number=data.model_number,
        ram_gb=data.ram_gb,
        specs=data.specs,
    )


@router.delete("/model-specs/{model_id}")
def reset_model_specs(model_id: uuid.UUID, ctx: Transact, db: DB):
    """back to the built-in sheet (ADR-208)"""
    from app.modules.devices import types as dtypes

    return dtypes.reset_model_specs(db, ctx.shop_id, model_id)


@router.post("/model-specs/import")
def import_model_specs(data: LibraryCsvIn, ctx: Transact, db: DB):
    """CSV: brand, model, category, model_number + spec columns (os, chipset, display_in, …)"""
    from app.modules.devices import types as dtypes

    return dtypes.import_library(db, ctx.shop_id, ctx.id, data.csv)


@router.post("/reclassify/preview")
def reclassify_preview(data: ReclassifyIn, ctx: Transact, db: DB):
    from app.modules.devices import types as dtypes

    return dtypes.reclassify_preview(
        db, ctx.shop_id, data.device_ids, data.to_category, data.model_id
    )


@router.post("/reclassify/apply")
def reclassify_apply(data: ReclassifyIn, ctx: Transact, db: DB):
    from app.modules.devices import types as dtypes

    return dtypes.reclassify_apply(
        db, ctx.shop_id, ctx.id, data.device_ids, data.to_category, data.model_id, data.reason
    )


@router.post("/from-item/{accessory_id}", response_model=DeviceOut, status_code=201)
def from_item(accessory_id: uuid.UUID, data: ConvertIn, ctx: Transact, db: DB):
    """one counted watch / tablet becomes one serialized unit (the item's count goes down by one)"""
    from app.modules.devices import types as dtypes

    return dtypes.convert_item(db, ctx.shop_id, ctx.id, accessory_id, data.identity, data.cost)


@router.get("/lock-unchecked")
def lock_unchecked(ctx: Ctx, db: DB):
    """used units in stock whose locks were never checked, or failed"""
    from app.modules.devices import types as dtypes

    return dtypes.lock_unchecked(db, ctx.shop_id)


@router.post("/{device_id}/lock-check", response_model=DeviceOut)
def lock_check(device_id: uuid.UUID, data: LockCheckIn, ctx: Transact, db: DB):
    from app.modules.devices import types as dtypes

    d = service.get_device(db, ctx.shop_id, device_id)
    dtypes.record_lock_check(db, ctx.shop_id, ctx.id, d, data.checks, data.note)
    db.commit()
    return service.get_device_out(db, ctx.shop_id, device_id)


class PartsIn(BaseModel):
    parts: list[str] = Field(default_factory=list, max_length=20)
    note: str | None = Field(default=None, max_length=300)


@router.post("/{device_id}/use-for-parts", response_model=DeviceOut)
def use_for_parts(device_id: uuid.UUID, data: PartsIn, ctx: Transact, db: DB):
    """owner 2026-11-15 (ADR-085): the phone is taken apart and its camera / screen / battery … are
    used in the shop. It leaves the stock, and what it cost becomes a cost of the business (in the
    profit report). Owner / manager only; the history keeps which parts and why."""
    from app.core.errors import Conflict, Forbidden
    from app.modules.devices.service import apply_event
    from app.modules.devices.state import DeviceStatus, EventType
    from app.modules.ledger import accounts as acc
    from app.modules.ledger.service import Posting, post

    if not ctx.can(Cap.VIEW_COST):
        raise Forbidden()
    d = service.get_device(db, ctx.shop_id, device_id)
    if d.status not in (DeviceStatus.IN_STOCK, DeviceStatus.FAULTY):
        raise Conflict(
            code="not_in_stock",
            message_en="Only a phone in the shop can be taken apart for parts.",
            message_ur="صرف دکان میں موجود موبائل پرزوں کے لیے کھولا جا سکتا ہے۔",
        )
    parts = [p.strip()[:40] for p in data.parts if p.strip()]
    cost = d.cost_price or 0
    group_id = None
    if cost > 0:
        posting = Posting(
            document_type="parts_use",
            document_id=d.id,
            memo=f"Used for parts: {d.imei1}",
        )
        posting.debit(
            acc.SysAccount.COGS, cost, device_id=d.id, memo="Phone used for parts"
        ).credit(acc.SysAccount.INVENTORY, cost, device_id=d.id)
        group_id = post(db, ctx.shop_id, ctx.id, posting).id
    apply_event(
        db,
        ctx.shop_id,
        ctx.id,
        d,
        EventType.USED_FOR_PARTS,
        amount=cost,
        ledger_group_id=group_id,
        document_type="parts_use",
        document_id=d.id,
        data={"parts": parts, "note": data.note},
    )
    db.commit()
    return _hide_cost(ctx, service.get_device_out(db, ctx.shop_id, device_id))


class PtaCheckIn(BaseModel):
    result: Literal["pta_approved", "non_pta", "blocked"]
    via: Literal["dirbs", "sms"] = "dirbs"
    note: str | None = Field(default=None, max_length=200)


@router.post("/{device_id}/pta-check", response_model=DeviceOut)
def pta_check(device_id: uuid.UUID, data: PtaCheckIn, ctx: Transact, db: DB):
    """owner 2026-11-15 (ADR-082): the shopkeeper checked the IMEI on PTA's DIRBS (the website or
    SMS 8484) and says what it answered. Approved / Non-PTA set the phone's PTA status; Blocked is
    recorded and shown, nothing else changes. Kept on the phone's history (who, when, how)."""
    from app.modules.devices.service import apply_event
    from app.modules.devices.state import EventType

    d = service.get_device(db, ctx.shop_id, device_id)
    before = d.pta_status
    if data.result in ("pta_approved", "non_pta"):
        d.pta_status = data.result
    apply_event(
        db,
        ctx.shop_id,
        ctx.id,
        d,
        EventType.PTA_CHECKED,
        data={"result": data.result, "via": data.via, "before": before, "note": data.note},
    )
    db.commit()
    return _hide_cost(ctx, service.get_device_out(db, ctx.shop_id, device_id))


@router.get("/{device_id}", response_model=DeviceDetailOut)
def get_device(device_id: uuid.UUID, ctx: Ctx, db: DB):
    d = _hide_cost(
        ctx, service.with_source(db, [service.get_device_out(db, ctx.shop_id, device_id)])[0]
    )
    device = service.get_device(db, ctx.shop_id, device_id)
    events = service.history(db, ctx.shop_id, device_id)
    return {**d, "accessories": list(device.accessories), "recent_events": events[-5:]}


@router.get("/{device_id}/sheet", response_class=HTMLResponse)
def device_sheet(
    device_id: uuid.UUID,
    ctx: Ctx,
    db: DB,
    format: Literal["thermal", "a4"] = "thermal",
    fields: str | None = None,
    lang: str | None = Query(default=None, pattern="^(en|ur)$"),
):
    """ADR-114: the phone's details as an 80 mm slip or an A4 page, with the lines ticked — the
    page the phone's screen previews, prints, downloads and shares. Read-only."""
    from app.modules.devices import sheet

    return sheet.sheet_html(
        db,
        ctx.shop_id,
        device_id,
        fmt=format,
        fields=fields,
        lang=lang,
        can_cost=ctx.can(Cap.VIEW_COST),
    )


@router.get("/{device_id}/history", response_model=list[EventOut])
def device_history(device_id: uuid.UUID, ctx: Ctx, db: DB):
    rows = service.history(db, ctx.shop_id, device_id)
    if not ctx.can(Cap.VIEW_COST):
        rows = [{**r, "amount": None} if r["type"] == "purchased" else r for r in rows]
    if not ctx.can(Cap.VIEW_SALE_HISTORY):  # ADR-146: what it went for on an earlier day
        from app.core.clock import local_date
        from app.core.clock import today as shop_today

        t = shop_today()
        rows = [
            {**r, "amount": None} if r.get("at") and local_date(r["at"]) < t else r for r in rows
        ]
    return rows


@router.patch("/{device_id}", response_model=DeviceOut)
def update_device(device_id: uuid.UUID, data: DeviceUpdate, ctx: Transact, db: DB):
    return _hide_cost(ctx, service.update_device(db, ctx.shop_id, ctx, device_id, data))


class ImeiFixIn(BaseModel):
    imei1: str | None = Field(default=None, max_length=30)
    imei2: str | None = Field(default=None, max_length=30)
    clear_imei2: bool = False
    reason: str = Field(min_length=2, max_length=200)


@router.post("/{device_id}/correct-imei", response_model=DeviceOut)
def correct_imei(
    device_id: uuid.UUID,
    data: ImeiFixIn,
    ctx: Annotated[Ctx, Depends(require_cap(Cap.VOID))],
    db: DB,
):
    """owner / manager: put right an IMEI typed wrong (ADR-056); the history keeps the old one"""
    return service.correct_imei(
        db,
        ctx.shop_id,
        ctx.id,
        device_id,
        imei1=data.imei1,
        imei2=data.imei2,
        clear_imei2=data.clear_imei2,
        reason=data.reason.strip(),
    )


@router.put("/{device_id}/accessories", response_model=list[AccessoryItemOut])
def set_accessories(device_id: uuid.UUID, items: list[AccessoryItemIn], ctx: Transact, db: DB):
    return service.set_accessories(db, ctx.shop_id, ctx.id, device_id, items)


@router.post("/{device_id}/events", response_model=DeviceOut, status_code=201)
def raise_event(device_id: uuid.UUID, data: EventIn, ctx: Transact, db: DB):
    return _hide_cost(ctx, service.raise_event(db, ctx.shop_id, ctx.id, device_id, data))


class CancelIn(BaseModel):
    reason: str = Field(min_length=2, max_length=300)


class OpeningCostIn(BaseModel):
    cost: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    reason: str = Field(min_length=2, max_length=200)


@router.post("/{device_id}/opening-cost", response_model=DeviceOut)
def opening_cost(device_id: uuid.UUID, data: OpeningCostIn, ctx: Transact, db: DB):
    """ADR-168: the wrong cost was typed for a unit entered as old stock (owner / manager)"""
    from app.modules.devices import opening

    opening.change_cost(db, ctx.shop_id, ctx, device_id, data.cost, data.reason.strip())
    return service.get_device_out(db, ctx.shop_id, device_id)


@router.post("/{device_id}/cancel-opening", response_model=DeviceOut)
def cancel_opening(device_id: uuid.UUID, data: CancelIn, ctx: Transact, db: DB):
    return _hide_cost(
        ctx, service.cancel_opening_stock(db, ctx.shop_id, ctx, device_id, data.reason)
    )
