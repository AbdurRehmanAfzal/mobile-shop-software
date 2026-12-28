"""The shopkeeper's side: reminder status for the bar / popup / lock screen, snooze, the thank-you,
redeeming a renewal code, the renewal receipt, and a full backup of the shop's data."""

import csv
import datetime as dt
import io
import uuid
import zipfile
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import HTMLResponse, Response
from pydantic import BaseModel, Field

from app.core.clock import now as shop_now
from app.core.errors import NotFound, ValidationFailed
from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx, require_cap
from app.modules.admin import fees, plans
from app.modules.admin.fees import FeePayment
from app.modules.audit.service import record_audit
from app.modules.plan import reminders, renewal
from app.modules.plan.models import PlanRenewalCode

router = APIRouter(prefix="/api/v1/plan", tags=["plan"])
Money = Annotated[Ctx, Depends(require_cap(Cap.VIEW_COST))]  # owner + manager
Owner = Annotated[Ctx, Depends(require_cap(Cap.MANAGE_SETTINGS))]
Lang = Annotated[str | None, Query(pattern="^(en|ur)$")]


class SnoozeIn(BaseModel):
    option: Literal["4h", "tomorrow", "3d"]


class ThanksIn(BaseModel):
    payment_id: uuid.UUID


class RedeemIn(BaseModel):
    code: str = Field(min_length=10, max_length=400)


@router.get("/reminder")
def reminder(ctx: Ctx, db: DB, event: Literal["login", "open", "idle"] = "open"):
    """Every role may ask; staff get the short notice only (no money, no billing details)."""
    return reminders.status(db, ctx, event=event)


@router.post("/reminder/shown", status_code=204)
def shown(ctx: Money, db: DB):
    reminders.mark_shown(db, ctx)


@router.post("/reminder/snooze")
def snooze(data: SnoozeIn, ctx: Money, db: DB):
    until = reminders.snooze(db, ctx, data.option)
    return {"snoozed_until": until}


@router.post("/reminder/thanks", status_code=204)
def thanks(data: ThanksIn, ctx: Ctx, db: DB):
    # ADR-105: anyone who may be shown the thank-you (settings or cost rights) may mark it seen
    if not (ctx.can(Cap.MANAGE_SETTINGS) or ctx.can(Cap.VIEW_COST)):
        from app.core.errors import Forbidden

        raise Forbidden()
    reminders.thanks_seen(db, ctx, data.payment_id)


@router.post("/redeem")
def redeem(data: RedeemIn, ctx: Owner, db: DB):
    """A signed renewal code from the provider (works offline): extends the plan once."""
    from app.core.config import settings
    from app.modules.admin import licenses

    info = renewal.parse_code(data.code)
    org = ctx.shop.organisation
    if licenses.is_revoked(db, info["nonce"]):
        raise ValidationFailed(
            code="renewal_code_revoked",
            message_en="This renewal code was cancelled by the software provider",
            message_ur="یہ تجدیدی کوڈ سافٹ ویئر فراہم کرنے والے نے منسوخ کر دیا ہے",
        )
    # the one-PC install has its own organisation id: the first valid key links it to the
    # customer it was issued for, and later keys must be for the same customer (docs/28)
    if settings.local_mode and org.license_org_id is None and info["org_id"] != org.id:
        org.license_org_id = info["org_id"]
    if info["org_id"] not in (org.id, org.license_org_id):
        raise ValidationFailed(
            code="renewal_code_other_shop",
            message_en="This renewal code was issued for a different shop",
            message_ur="یہ تجدیدی کوڈ کسی اور دکان کے لیے جاری ہوا تھا",
        )
    if db.scalar(PlanRenewalCode.__table__.select().where(PlanRenewalCode.nonce == info["nonce"])):
        raise ValidationFailed(
            code="renewal_code_used",
            message_en="This renewal code has already been used",
            message_ur="یہ تجدیدی کوڈ پہلے استعمال ہو چکا ہے",
        )
    if settings.local_mode and org.grace_days == 0:
        org.grace_days = None  # ADR-155: the trial had no grace; a paid period has the usual one
    licenses.mark_redeemed(db, info["nonce"], "local" if settings.local_mode else "cloud")
    db.add(
        PlanRenewalCode(
            organisation_id=org.id,
            nonce=info["nonce"],
            months=info["months"],
            redeemed_by=ctx.user.id,
        )
    )
    p = fees.record_manual(
        db,
        ctx.shop,
        by=ctx.user,
        amount=org.monthly_fee * info["months"],
        method="renewal_code",
        months=info["months"],
        reference=info["nonce"],
        paid_on=info["issued"],
        note="Renewal code",
        to_dues=Decimal(0),  # a code buys months; it never settles unpaid fee (ADR-053)
    )
    record_audit(
        db,
        shop_id=ctx.shop.id,
        user_id=ctx.user.id,
        entity="organisation",
        entity_id=org.id,
        action="renewal_code",
        after={"months": info["months"], "nonce": info["nonce"], "until": str(org.plan_expires_at)},
    )
    db.commit()
    return {
        "until": org.plan_expires_at,
        "receipt_no": p.receipt_no,
        "status": plans.status_of(org),
    }


# ---- receipt ----------------------------------------------------------------------------------


@router.get("/receipts/{payment_id}", response_class=HTMLResponse)
def receipt(
    payment_id: uuid.UUID,
    ctx: Money,
    db: DB,
    lang: Annotated[str | None, Query(pattern="^(en|ur|roman)$")] = None,
    format: Annotated[str, Query(pattern="^(a4|thermal)$")] = "a4",
):
    """A print-ready page for a payment of this shop, A4 or 80 mm: the receipt (SUB-0001 …) of an
    approved one, the unpaid invoice of one still waiting to be checked, a cancelled one marked so
    (ADR-205)."""
    from app.modules.plan import receipt as rc

    p = db.get(FeePayment, payment_id)
    if p is None or p.organisation_id != ctx.shop.organisation_id:
        raise NotFound(code="receipt_not_found")
    return HTMLResponse(rc.page(db, p, lang=lang, fmt=format))


@router.get("/fee-invoice", response_class=HTMLResponse)
def fee_invoice(ctx: Money, db: DB, lang: Lang = None):
    """The software fee invoice: packages not yet paid for, paid / part paid / unpaid (ADR-053)."""
    from app.modules.plan.invoice import fee_invoice_html

    return HTMLResponse(fee_invoice_html(db, ctx.shop, ur=lang == "ur"))


# ---- backup -----------------------------------------------------------------------------------


@router.get("/backup")
def backup(ctx: Money, db: DB, lang: Lang = None):
    """Everything the shop would want to keep, as CSV files in one zip: works while soft-locked."""
    from app.modules.exports import router as ex

    parts: dict[str, Response] = {
        "stock-all.csv": ex.stock(ctx, db, "csv", lang, status=None),
        "people.csv": ex.parties(ctx, db, "csv", lang),
        "udhaar-khata.csv": ex.khata(ctx, db, "csv", lang),
    }
    if ctx.can(Cap.REPORTS_ALL):
        far = dt.date(2000, 1, 1)
        today = dt.date.today() + dt.timedelta(days=1)
        parts["sales.csv"] = ex.sales(ctx, db, "csv", lang, far, today)
        parts["purchases.csv"] = ex.purchases(ctx, db, "csv", lang, far, today)
        parts["expenses.csv"] = ex.expenses(ctx, db, "csv", lang, far, today)
    # accessories straight from the table (no export route of their own)
    from sqlalchemy import select

    from app.modules.accessories.models import Accessory

    buf = io.StringIO()
    buf.write("﻿")
    w = csv.writer(buf)
    w.writerow(["SKU", "Name", "Category", "Qty", "Avg cost", "Price", "Reorder at"])
    for a in db.scalars(select(Accessory).where(Accessory.shop_id == ctx.shop_id)).all():
        w.writerow([a.sku, a.name, a.category, a.qty, a.avg_cost, a.price, a.reorder_level])
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, resp in parts.items():
            z.writestr(name, resp.body)
        z.writestr("accessories.csv", buf.getvalue().encode("utf-8"))
        z.writestr(
            "README.txt",
            f"Mobile Shop backup of {ctx.shop.name} taken {shop_now():%d-%m-%Y %H:%M}.\n"
            "CSV files open in Excel. Your data on the server is never deleted; this copy is yours to keep.\n",
        )
    record_audit(
        db,
        shop_id=ctx.shop_id,
        user_id=ctx.user.id,
        entity="shop",
        entity_id=ctx.shop_id,
        action="backup",
        after={"files": sorted(parts) + ["accessories.csv"]},
    )
    db.commit()
    stamp = dt.date.today().isoformat()
    return Response(
        content=out.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="mobileshop-backup-{stamp}.zip"'},
    )
