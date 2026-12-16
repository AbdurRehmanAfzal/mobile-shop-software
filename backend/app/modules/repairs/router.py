import datetime as dt
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import HTMLResponse

from app.core.access import no_profit
from app.core.errors import Forbidden
from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx, CurrentContext, get_current_context
from app.modules.repairs import hub, service
from app.modules.repairs import labs as labs_svc
from app.modules.repairs.models import RepairStatus
from app.modules.repairs.schemas import (
    FAULT_CODES,
    BackIn,
    CancelIn,
    DeliverIn,
    LabDetailOut,
    LabStats,
    PartIn,
    RepairCreate,
    RepairOut,
    RepairUpdate,
    SendIn,
    StatusIn,
    TripOut,
)
from app.modules.units.router import _plain

router = APIRouter(prefix="/api/v1/repairs", tags=["repairs"])


def _creator(ctx: Annotated[CurrentContext, Depends(get_current_context)]) -> CurrentContext:
    if not ctx.can(Cap.REPAIR_CREATE):
        raise Forbidden()
    return ctx


def _worker(ctx: Annotated[CurrentContext, Depends(get_current_context)]) -> CurrentContext:
    if not (ctx.can(Cap.REPAIR_WORK) or ctx.can(Cap.REPAIR_CREATE)):
        raise Forbidden()
    return ctx


Creator = Annotated[CurrentContext, Depends(_creator)]
Worker = Annotated[CurrentContext, Depends(_worker)]


@router.get("/technicians")
def technicians(ctx: Worker, db: DB):
    """owner 2026-11-15 (ADR-087): the shop's own people who can repair"""
    return service.technicians(db, ctx.organisation_id)


@router.get("/board")
def board(
    ctx: Worker,
    db: DB,
    view: Literal["open", "shop", "lab", "ready", "late", "done", "unfixed", "all"] = "open",
    side: Literal["customer", "own"] | None = None,
    q: str | None = Query(default=None, max_length=60),
    party_id: uuid.UUID | None = None,
    lab_id: uuid.UUID | None = None,
    technician_id: uuid.UUID | None = None,
    limit: int = Query(default=200, ge=1, le=500),
):
    """ADR-181: the repairs of one filter, with the count under every filter"""
    return _plain(
        hub.board(
            db,
            ctx.shop_id,
            view=view,
            side=side,
            q=q,
            party_id=party_id,
            lab_id=lab_id,
            technician_id=technician_id,
            limit=limit,
        )
    )


def _khata(ctx: Creator) -> CurrentContext:
    """len-den with people: the khata switch (ADR-146)"""
    ctx.require(Cap.VIEW_LEDGER)
    return ctx


Khata = Annotated[CurrentContext, Depends(_khata)]


@router.get("/customers")
def customers(ctx: Khata, db: DB, q: str | None = Query(default=None, max_length=60)):
    """ADR-181: everyone who gave something for repair, with what he still owes for it"""
    return _plain(hub.customers(db, ctx.shop_id, q))


@router.get("/staff")
def staff(ctx: Worker, db: DB):
    """ADR-181: the shop's own people who repair and what each has in hand"""
    return _plain(hub.staff(db, ctx.shop_id, ctx.organisation_id))


@router.get("/money")
def repairs_money(
    ctx: Khata, db: DB, date_from: dt.date | None = None, date_to: dt.date | None = None
):
    """ADR-181: what is owed on repairs either way, and what was paid in the period and how"""
    from app.modules.repairs import report

    d_from, d_to = report.period(date_from, date_to)
    return _plain(hub.money_in_out(db, ctx.shop_id, d_from, d_to, can_cost=ctx.can(Cap.VIEW_COST)))


@router.get("/stats")
def repairs_stats(
    ctx: Worker, db: DB, date_from: dt.date | None = None, date_to: dt.date | None = None
):
    """ADR-181: the repairs audit's figures on the repairs screen itself"""
    from app.modules.repairs import report

    ctx.require(Cap.REPORTS_ALL)
    d_from, d_to = report.period(date_from, date_to)
    found = hub.stats(db, ctx.shop_id, d_from, d_to, can_cost=ctx.can(Cap.VIEW_COST))
    return _plain(no_profit(ctx, found))


@router.get("/report")
def repairs_report(
    ctx: Worker,
    db: DB,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    format: Annotated[str, Query(pattern="^(pdf|xlsx)$")] = "pdf",
    lang: Annotated[str | None, Query(pattern="^(en|ur|roman)$")] = None,
):
    """owner 2026-11-15 (ADR-087): the shop's repairs of the period in detail (A4 / Excel)"""
    from app.core.permissions import Cap as _Cap
    from app.modules.repairs import report

    if not ctx.can(_Cap.REPORTS_ALL):
        raise Forbidden()
    d_from, d_to = report.period(date_from, date_to)
    return report.jobs_report(db, ctx, d_from, d_to, format, lang == "ur")


@router.get("/labs/report")
def labs_report(
    ctx: Worker,
    db: DB,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    lab_id: uuid.UUID | None = None,
    format: Annotated[str, Query(pattern="^(pdf|xlsx)$")] = "pdf",
    lang: Annotated[str | None, Query(pattern="^(en|ur|roman)$")] = None,
):
    """owner 2026-11-15 (ADR-087): the outside labs / technicians: phones sent, fixed, money"""
    from app.core.permissions import Cap as _Cap
    from app.modules.repairs import report

    if not ctx.can(_Cap.REPORTS_ALL):
        raise Forbidden()
    d_from, d_to = report.period(date_from, date_to)
    return report.labs_report(db, ctx, d_from, d_to, lab_id, format, lang == "ur")


@router.get("/labs", response_model=list[LabStats])
def labs(ctx: Worker, db: DB):
    """every repair lab / outside technician with its record (docs/34)"""
    return labs_svc.labs(db, ctx.shop_id)


@router.get("/labs/{party_id}", response_model=LabDetailOut)
def lab_detail(party_id: uuid.UUID, ctx: Worker, db: DB):
    return labs_svc.lab_detail(db, ctx.shop_id, party_id)


@router.get("/fault-codes")
def fault_codes():
    return [{"code": k, "en": v[0], "ur": v[1]} for k, v in FAULT_CODES.items()]


@router.get("", response_model=list[RepairOut])
def list_jobs(
    ctx: Worker,
    db: DB,
    status: RepairStatus | None = None,
    open_only: bool = True,
    party_id: uuid.UUID | None = None,
    technician_id: uuid.UUID | None = None,
    q: str | None = Query(default=None, max_length=60),
    limit: int = Query(default=100, le=500),
):
    rows = service.list_jobs(
        db,
        ctx.shop_id,
        status=status,
        open_only=open_only,
        party_id=party_id,
        technician_id=technician_id,
        q=q,
        limit=limit,
    )
    return [service.to_out(db, j) for j in rows]


@router.post("", response_model=RepairOut, status_code=201)
def create(data: RepairCreate, ctx: Creator, db: DB):
    return service.to_out(db, service.create_job(db, ctx.shop_id, ctx.id, data))


@router.get("/{job_id}", response_model=RepairOut)
def get(job_id: uuid.UUID, ctx: Worker, db: DB):
    return service.to_out(db, service.get_job(db, ctx.shop_id, job_id))


@router.patch("/{job_id}", response_model=RepairOut)
def update(job_id: uuid.UUID, data: RepairUpdate, ctx: Worker, db: DB):
    return service.to_out(db, service.update_job(db, ctx.shop_id, ctx.id, job_id, data))


@router.put("/{job_id}/parts", response_model=RepairOut)
def parts(job_id: uuid.UUID, items: list[PartIn], ctx: Worker, db: DB):
    return service.to_out(db, service.set_parts(db, ctx.shop_id, ctx.id, job_id, items))


@router.post("/{job_id}/status", response_model=RepairOut)
def status(job_id: uuid.UUID, data: StatusIn, ctx: Worker, db: DB):
    return service.to_out(
        db, service.set_status(db, ctx.shop_id, ctx.id, job_id, data.status, data.note)
    )


@router.post("/{job_id}/deliver", response_model=RepairOut)
def deliver(job_id: uuid.UUID, data: DeliverIn, ctx: Creator, db: DB):
    return service.to_out(db, service.deliver(db, ctx.shop_id, ctx.id, job_id, data))


@router.post("/{job_id}/lab", response_model=TripOut, status_code=201)
def send_to_lab(job_id: uuid.UUID, data: SendIn, ctx: Worker, db: DB):
    d = labs_svc.send(db, ctx.shop_id, ctx.id, job_id, **data.model_dump())
    return labs_svc.trip_out(db, d)


@router.post("/{job_id}/lab/{dispatch_id}/back", response_model=TripOut)
def back_from_lab(job_id: uuid.UUID, dispatch_id: uuid.UUID, data: BackIn, ctx: Creator, db: DB):
    d = labs_svc.back(
        db,
        ctx.shop_id,
        ctx.id,
        job_id,
        dispatch_id,
        **{**data.model_dump(), "payment": data.payment},
    )
    return labs_svc.trip_out(db, d)


@router.post("/{job_id}/lab/{dispatch_id}/cancel", response_model=TripOut)
def cancel_lab(job_id: uuid.UUID, dispatch_id: uuid.UUID, data: CancelIn, ctx: Worker, db: DB):
    d = labs_svc.cancel(db, ctx.shop_id, ctx.id, job_id, dispatch_id, data.reason)
    return labs_svc.trip_out(db, d)


@router.post("/{job_id}/cancel", response_model=RepairOut)
def cancel(job_id: uuid.UUID, data: CancelIn, ctx: Ctx, db: DB):
    """owner 2026-11-15 (ADR-087): delete a repair taken in by mistake (owner / manager)"""
    job = service.cancel_job(db, ctx.shop_id, ctx, job_id, data.reason)
    return service.to_out(db, job)


@router.get("/{job_id}/job-sheet", response_class=HTMLResponse)
def job_sheet(
    job_id: uuid.UUID, ctx: Ctx, db: DB, lang: str | None = Query(default=None, pattern="^(en|ur)$")
):
    return service.job_sheet_html(db, ctx.shop_id, job_id, lang)
