"""Report downloads (FR-PLT-07, FR-RPT-02) as CSV, Excel (.xlsx) or a print-ready page for PDF.

Every route takes `?format=csv|xlsx|pdf` (default csv; the old `*.csv` paths still work).
CSV is UTF-8 with BOM so Excel shows Urdu. "pdf" returns an HTML page that opens the print
dialog ("Save as PDF"): the browser shapes Nastaliq correctly, which server PDF libraries do not.
Cost/profit columns only for roles with VIEW_COST."""

import csv
import datetime as dt
import io
import uuid
from collections.abc import Iterable
from decimal import Decimal
from types import SimpleNamespace
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse, Response
from sqlalchemy import select

from app.core.clock import local_date
from app.core.clock import today as shop_today
from app.core.errors import NotFound
from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx, require_cap
from app.modules.catalogue.models import Brand, Colour, Model, Storage
from app.modules.devices.models import Device
from app.modules.devices.router import multi_filters
from app.modules.devices.types import cpid_label, lock_text, pta_out
from app.modules.expenses.models import Expense, ExpenseCategory
from app.modules.exports import tones
from app.modules.ledger.service import party_statement
from app.modules.parties.models import Party
from app.modules.purchases.models import Purchase
from app.modules.reports import service as rep
from app.modules.sales.models import Invoice

router = APIRouter(prefix="/api/v1/exports", tags=["exports"])
Reports = Annotated[Ctx, Depends(require_cap(Cap.REPORTS_ALL))]


Fmt = Literal["csv", "xlsx", "pdf"]
Lang = Annotated[str | None, Query(pattern="^(en|ur)$")]

# column headers and report names in Urdu (owner 2026-10-29: a report comes out in the language
# chosen just before it is made; English unless Urdu is picked)
UR_HEADERS = {
    "#": "#",
    "Account": "کھاتہ",
    "Opening": "شروع میں",
    "Money in": "آئے",
    "Money out": "گئے",
    "Should be": "ہونے چاہئیں",
    "Counted": "گنے",
    "Difference": "فرق",
    "Active": "فعال",
    "Advice / expected sale": "مشورہ / متوقع فروخت",
    "Amount": "رقم",
    "Asking price": "مانگی قیمت",
    "Balance (+ they owe / − we owe)": "بقایا (+ وہ دیں / − ہم دیں)",
    "Bill": "بل",
    "Brand": "برانڈ",
    "CNIC": "شناختی کارڈ",
    "Category": "قسم",
    "City": "شہر",
    "Colour": "رنگ",
    "Condition": "حالت",
    "Cost": "خرید قیمت",
    "Customer": "گاہک",
    "Date": "تاریخ",
    "Days in stock": "اسٹاک میں دن",
    "Days left": "باقی دن",
    "Details": "تفصیل",
    "Discount": "رعایت",
    "I have to give": "مجھے دینے ہیں",
    "I will get": "مجھے لینے ہیں",
    "IMEI": "IMEI",
    "IMEI 2": "IMEI 2",
    "In stock": "اسٹاک میں",
    "Invoice": "بل نمبر",
    "Item": "چیز",
    "Model": "ماڈل",
    "Name": "نام",
    "Name (Urdu)": "نام (اردو)",
    "No": "نمبر",
    "PTA": "PTA",
    "Paid": "ادا",
    "Paid by": "ادائیگی کا طریقہ",
    "Party": "فریق",
    "Phone": "فون",
    "Phones": "فون",
    "Profit": "منافع",
    "Purchase": "خریداری",
    "Qty": "تعداد",
    "Reference": "حوالہ",
    "Returned": "واپس",
    "SIM time (months)": "سم ٹائم (مہینے)",
    "Sold": "بِکا",
    "Sold by": "بیچنے والا",
    "Sold in 30 days": "30 دن میں بِکے",
    "Status": "حیثیت",
    "Storage": "اسٹوریج",
    "Subtotal": "میزان",
    "Tax": "ٹیکس",
    "Total": "کل",
    "Type": "قسم",
    "Verification": "تصدیق",
    "WhatsApp": "واٹس ایپ",
    "Device": "ڈیوائس",
    "Battery %": "بیٹری %",
    "Battery cycles": "بیٹری سائیکل",
    "Region code": "ریجن کوڈ",
    "SIM": "سم",
    "Grade": "گریڈ",
    "RAM (GB)": "ریم (GB)",
    "Serial": "سیریل",
    "Days in shop": "دکان میں دن",
    "Barcode": "بارکوڈ",
    "Bought from": "جس سے خریدا",
}
UR_TITLES = {
    "stock": "اسٹاک",
    "parties": "لوگ",
    "sales": "فروخت",
    "purchases": "خریداری",
    "expenses": "خرچے",
    "day": "دن کا حساب",
    "khata": "ادھار کھاتہ",
    "cash-days": "کیش اور بینک، دن بہ دن",
    "stock-summary": "اسٹاک کی مالیت",
    "profit-loss": "منافع و نقصان",
    "top-sellers": "سب سے زیادہ بِکنے والے",
    "forecast": "اندازہ",
    "stock-ageing": "پرانا اسٹاک",
    "statement": "کھاتہ",
}


def _file(
    fmt: str,
    ctx,
    db,
    lang: str | None,
    name: str,
    header: list[str],
    rows: Iterable[list],
    title: str | None = None,
    *,
    sums: list[tuple[str, object]] | None = None,
    own_total: bool = False,
    person=None,
) -> Response:
    """`sums`: the report's own figures (keys of `share.words.F`) for its WhatsApp message;
    `own_total`: its rows are not a plain list, so the page shows those figures and adds nothing
    up; `person`: whose report it is (ADR-180)."""
    from app.modules.exports import options

    rows = [["" if v is None else v for v in r] for r in rows]
    stamp = shop_today().isoformat()
    ur = lang == "ur"
    if ur:
        header = [UR_HEADERS.get(h, h) for h in header]
    # ADR-144: the columns the reader left out, cost and profit when asked
    o = options.get()
    if o and o.cols:
        return options.fields([header])
    costly = any(options.is_cost(h) for h in header)
    header, rows = options.cut(list(header), rows)
    if ur:
        base = name.split("-")[0] if name.startswith("statement") else name
        title = UR_TITLES.get(base, title or name)
    if o and o.msg:
        return _message(ctx, db, name, title, header, rows, sums, own_total, person, costly)
    if fmt == "xlsx":
        return _xlsx(name, stamp, header, rows)
    if fmt == "pdf":
        title = title or name.replace("-", " ").title()
        return _printable(ctx, db, title, header, rows, ur, sums if own_total else None)
    buf = io.StringIO()
    buf.write("\ufeff")
    w = csv.writer(buf)
    w.writerow(header)
    w.writerows(rows)
    return Response(
        content=buf.getvalue().encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{name}-{stamp}.csv"'},
    )


def _message(
    ctx, db, name, title, header, rows, sums, own_total, person, costly
) -> Response:
    """ADR-180: the report's WhatsApp message — the figures it names itself, else its totals"""
    from app.modules.auth.models import Shop
    from app.modules.exports import a4
    from app.modules.share.service import report

    body, _own = a4.body_rows(header, rows)
    figures = sums
    if figures is None:
        tot = a4.totals(header, rows) or (
            # one entry: its own figures
            a4.totals(header, [*body, [0 if isinstance(v, a4.NUM) else v for v in body[0]]])
            if len(body) == 1
            else None
        )
        # pieces are counted, money is money
        whole = {
            i
            for i in range(len(header))
            if all(isinstance(r[i], int) for r in rows if i < len(r) and r[i] not in ("", None))
        }
        figures = [
            (str(header[i]), int(v) if i in whole else v)
            for i, v in enumerate(tot or [])
            if v is not None
        ]
    return JSONResponse(
        report(
            db.get(Shop, ctx.shop_id),
            name=name,
            title=title or name.replace("-", " ").title(),
            figures=figures,
            count=None
            if own_total
            else sum(1 for r in body if a4._first(r) != "Opening balance"),
            person=person,
            costly=costly,
        )
    )


def _xlsx(name: str, stamp: str, header: list[str], rows: list[list]) -> Response:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill

    wb = Workbook()
    ws = wb.active
    ws.title = name[:31]
    ws.append(header)
    for cell in ws[1]:
        cell.font = Font(bold=True)
        cell.fill = PatternFill("solid", fgColor="E6E2DA")
    for r in rows:
        ws.append([float(v) if isinstance(v, Decimal) else v for v in r])
    ws.freeze_panes = "A2"
    # owner 2026-11-15 (ADR-078): prints on A4, one page wide, the header row on every page
    from openpyxl.worksheet.properties import PageSetupProperties

    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.orientation = "landscape" if len(header) > 6 else "portrait"
    ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.print_title_rows = "1:1"
    ws.print_options.gridLines = True
    for i, col in enumerate(zip(header, *rows, strict=False), start=1):
        width = max(len(str(v)) for v in col) + 2
        ws.column_dimensions[ws.cell(row=1, column=i).column_letter].width = min(max(width, 8), 45)
    out = io.BytesIO()
    wb.save(out)
    return Response(
        content=out.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{name}-{stamp}.xlsx"'},
    )


def _printable(
    ctx,
    db,
    title: str,
    header: list[str],
    rows: list[list],
    ur: bool = False,
    sums: list[tuple[str, object]] | None = None,
) -> Response:
    from app.modules.auth.models import Shop

    shop = db.get(Shop, ctx.shop_id)
    import html
    import re

    from app.modules.exports import a4, frame, options

    e = html.escape
    # ADR-145, for the accountant: the dates asked for, the totals as figure cards and as the
    # table's last row. Only figures of the report itself are added up.
    o = options.get()
    period = None
    if o and (o.d_from or o.d_to):
        day = lambda x: (
            "-".join(reversed(x.split("-"))) if re.fullmatch(r"\d{4}-\d\d-\d\d", x) else "…"
        )
        period = f"{day(o.d_from)} → {day(o.d_to)}"
    tot = None if sums is not None else a4.totals(header, rows)
    cards = ""
    if sums or tot:
        if sums is not None:
            from app.modules.share.words import F

            named = options.stats([(F[k][0], v, F[k][1 if ur else 0]) for k, v in sums if v])
            picked = [(x[2], x[1]) for x in named][:8]
        else:
            picked = [(header[i], v) for i, v in enumerate(tot) if v][:4]
        cards = (
            '<div class="stats">'
            + "".join(
                f'<div class="st"><span>{e(str(k))}</span><b class="{a4._cell(v, tones.column(k, title), False)}">{e(a4._s(v))}</b></div>'
                for k, v in picked
            )
            + "</div>"
        )
    # ADR-144: the one report look; many columns get a smaller type and wrap (A4 portrait, ADR-078)
    page = frame.shell(
        shop,
        title=title,
        period=period,
        who=None,
        ur=ur,
        body=a4._table(header, rows, None if sums is not None else "کل" if ur else "Total"),
        rows=len(rows),
        stats=cards,
    )
    return Response(content=page, media_type="text/html; charset=utf-8")


# owner 2026-11-09: the stock page downloads / shares what it shows: its filters, the fields the
# shopkeeper picked (`cols`, in that order) and its order. The keys are the stock page's field keys.
STOCK_COLS: dict[str, tuple[str, object]] = {
    "name": ("Device", lambda d: f"{d['brand_name']} {d['model_name']}"),
    "storage": (
        "Storage",
        lambda d: (
            d["storage_name"]
            if d["category"] != "watch"
            else (f"{d['size_mm']}mm" if d["size_mm"] else None)
        ),
    ),
    "colour": ("Colour", lambda d: d["colour_name"]),
    "condition": (
        "Condition",
        lambda d: " · ".join(x for x in (d["condition"], lock_text(d.get("lock_type"))) if x),
    ),
    "pta": ("PTA", lambda d: d["pta_status"]),
    "sim_time": ("SIM time (months)", lambda d: d["sim_time_months"]),
    "battery": ("Battery %", lambda d: d["battery_health"]),
    "cycles": ("Battery cycles", lambda d: d["battery_cycles"]),
    "region": ("Region code", lambda d: d["region_code"]),
    "sim": ("SIM", lambda d: d["sim_type"]),
    "simlock": (
        "SIM lock",
        lambda d: (
            None
            if not d.get("sim_lock")
            else "Unlocked"
            if d["sim_lock"] == "unlocked"
            else " ".join(x for x in ("Locked", d.get("sim_lock_carrier")) if x)
        ),
    ),
    "grade": ("Grade", lambda d: d["grade"]),
    "ram": ("RAM (GB)", lambda d: d["ram_gb"]),
    "imei": ("IMEI", lambda d: d["imei1"]),
    "imei2": ("IMEI 2", lambda d: d["imei2"]),
    "serial": ("Serial", lambda d: d["serial"]),
    "barcode": ("Barcode", lambda d: d["barcode"]),
    "days": ("Days in shop", lambda d: _days_in(d["last_event_at"])),
    "source": ("Bought from", lambda d: d.get("source_party_name")),
    "cost": ("Cost", lambda d: d["cost_price"]),
    "asking": ("Asking price", lambda d: d["asking_price"]),
    "status": ("Status", lambda d: d["status"]),
    "verification": ("Verification", lambda d: d["verification_status"]),
}


def _cpid(db, ctx) -> str:
    from app.modules.auth.models import Shop

    return cpid_label(db.get(Shop, ctx.shop_id))


def _days_in(at) -> int | None:
    if at is None:
        return None
    if at.tzinfo is None:
        at = at.replace(tzinfo=dt.UTC)
    return max(0, (dt.datetime.now(dt.UTC) - at).days)


def _stock_found(
    ctx,
    db,
    cols: str,
    status: str | None,
    q: str | None,
    brand_id: uuid.UUID | None,
    filters: dict,
    sort: str | None,
    desc: bool,
) -> tuple[list[str], list[dict]]:
    from app.modules.devices import service as devices

    keys = [k for k in cols.split(",") if k in STOCK_COLS]
    if not ctx.can(Cap.VIEW_COST):
        keys = [k for k in keys if k != "cost"]
    keys = keys or ["name"]
    found = devices.list_devices(
        db,
        ctx.shop_id,
        status=status if status and status != "all" else None,
        q=q or None,
        brand_id=brand_id,
        limit=5000,
        **filters,
    )
    if sort in STOCK_COLS and (sort != "cost" or "cost" in keys):
        get = STOCK_COLS[sort][1]
        have = [d for d in found if get(d) is not None]
        none = [d for d in found if get(d) is None]
        found = sorted(have, key=get, reverse=desc) + none
    elif sort == "oldest":
        found = list(reversed(found))
    return keys, found


@router.get("/stock.csv")
@router.get("/stock")
def stock(
    ctx: Ctx,
    db: DB,
    format: Fmt = "csv",
    lang: Lang = None,
    status: str | None = "in_stock",
    cols: str | None = None,
    q: str | None = None,
    brand_id: uuid.UUID | None = None,
    condition: str | None = None,
    pta_status: str | None = None,
    category: str | None = None,
    grade: str | None = None,
    ram_gb: int | None = None,
    price_min: Decimal | None = None,
    price_max: Decimal | None = None,
    lock_unchecked: bool = False,
    model_id: uuid.UUID | None = None,
    with_faulty: bool = False,
    sort: str | None = None,
    desc: bool = False,
    copy: Literal["screen", "staff", "customer"] = "screen",
    locked: bool | None = None,
    statuses: str | None = None,
    brand_ids: str | None = None,
    conditions: str | None = None,
    pta_statuses: str | None = None,
    categories: str | None = None,
):
    # owner 2026-11-15 (ADR-078): a price list for the staff (every field + asking, no cost / seller)
    # or for customers (what they ask about + price, phones for sale); the PDF fits A4
    from app.modules.exports import stock_sheet

    if copy != "screen":
        keys_ = stock_sheet.STAFF_KEYS if copy == "staff" else stock_sheet.CUSTOMER_KEYS
        cols = ",".join(keys_)
        if copy == "customer":
            status = "in_stock"
    if cols:
        keys, found = _stock_found(
            ctx,
            db,
            cols,
            status,
            q,
            brand_id,
            {
                "condition": condition,
                "pta_status": pta_status,
                "category": category,
                "grade": grade,
                "ram_gb": ram_gb,
                "price_min": price_min,
                "price_max": price_max,
                "lock_unchecked": lock_unchecked,
                "model_id": model_id,
                "with_faulty": with_faulty,
                "locked": locked,
                "multi": multi_filters(statuses, brand_ids, conditions, pta_statuses, categories),
            },
            sort,
            desc,
        )
        if format == "pdf":
            return stock_sheet.page(
                ctx, db, copy, keys, found, STOCK_COLS, UR_HEADERS, lang == "ur"
            )
        name = {"screen": "stock", "staff": "stock-prices", "customer": "phones-for-sale"}[copy]
        header = [STOCK_COLS[k][0] for k in keys]
        rows = [[STOCK_COLS[k][1](d) for k in keys] for d in found]
        if "source" in keys and copy == "screen" and ctx.can(Cap.VIEW_COST):  # ADR-093
            at = keys.index("source")
            for r, d in zip(rows, found, strict=True):
                if r[at] and d.get("source_party_phone"):
                    r[at] = f"{r[at]} · {d['source_party_phone']}"
        if "pta" in keys:  # ADR-083: CP ID as the shop's own name
            cp, at = _cpid(db, ctx), keys.index("pta")
            for r in rows:
                r[at] = pta_out(r[at], cp)
        return _file(format, ctx, db, lang, name, header, rows)
    cost = ctx.can(Cap.VIEW_COST)
    stmt = (
        select(Device, Brand.name, Model.name, Storage.name, Colour.name)
        .join(Brand, Brand.id == Device.brand_id)
        .join(Model, Model.id == Device.model_id)
        .outerjoin(Storage, Storage.id == Device.storage_id)
        .outerjoin(Colour, Colour.id == Device.colour_id)
        .where(Device.shop_id == ctx.shop_id)
        .order_by(Brand.name, Model.name)
    )
    if status and status != "all":
        stmt = stmt.where(Device.status == status)
    header = [
        "IMEI",
        "IMEI 2",
        "Brand",
        "Model",
        "Storage",
        "Colour",
        "Condition",
        "PTA",
        "SIM time (months)",
        "Status",
        "Verification",
        "Asking price",
    ]
    if cost:
        header.append("Cost")
    rows = []
    cp = _cpid(db, ctx)
    for d, b, m, s, c in db.execute(stmt).all():
        r = [
            d.imei1,
            d.imei2,
            b,
            m,
            s,
            c,
            d.condition,
            pta_out(d.pta_status, cp),
            d.sim_time_months,
            d.status,
            d.verification_status,
            d.asking_price,
        ]
        if cost:
            r.append(d.cost_price)
        rows.append(r)
    return _file(format, ctx, db, lang, "stock", header, rows)


@router.get("/parties.csv")
@router.get("/parties")
def parties(ctx: Ctx, db: DB, format: Fmt = "csv", lang: Lang = None):
    rows = db.scalars(select(Party).where(Party.shop_id == ctx.shop_id).order_by(Party.name)).all()
    return _file(
        format,
        ctx,
        db,
        lang,
        "parties",
        [
            "Name",
            "Name (Urdu)",
            "Phone",
            "WhatsApp",
            "CNIC",
            "City",
            "Type",
            "Balance (+ they owe / − we owe)",
            "Active",
        ],
        (
            [
                p.name,
                p.name_ur,
                p.phone,
                p.whatsapp,
                p.cnic,
                p.city,
                "/".join(p.kinds),
                p.balance,
                p.is_active,
            ]
            for p in rows
        ),
    )


@router.get("/parties/{party_id}/statement.csv")
@router.get("/parties/{party_id}/statement")
def statement(
    party_id: uuid.UUID,
    ctx: Ctx,
    db: DB,
    format: Fmt = "csv",
    lang: Lang = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    st = party_statement(db, ctx.shop_id, party_id, date_from, date_to)
    party = db.get(Party, party_id)
    if party is None:
        raise NotFound()
    rows = [["", "Opening balance", "", "", "", st["opening_balance"]]]
    rows += [
        [
            local_date(r["at"]).isoformat(),
            r["memo"] or r["document_type"],
            r["document_type"],
            r["debit"],
            r["credit"],
            r["balance"],
        ]
        for r in st["rows"]
        if not r["reversed"]
    ]
    return _file(
        format,
        ctx,
        db,
        lang,
        f"statement-{party.phone or party.name}",
        ["Date", "Details", "Type", "Debit (they owe)", "Credit (paid)", "Balance"],
        rows,
        sums=[
            ("opening", st["opening_balance"]),
            ("debit", sum((Decimal(str(r[3] or 0)) for r in rows[1:]), Decimal(0))),
            ("credit", sum((Decimal(str(r[4] or 0)) for r in rows[1:]), Decimal(0))),
            ("closing", st["closing_balance"]),
        ],
        person=party,
    )


@router.get("/parties/{party_id}/ledger")
def account_ledger(
    party_id: uuid.UUID,
    ctx: Ctx,
    db: DB,
    format: Fmt = "pdf",
    lang: Lang = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    """owner 2026-11-18 (ADR-103): one person's khata as an account ledger — opening balance,
    every bill with its items and every payment, debit / credit / running balance, totals"""
    from app.modules.exports import statements

    led = statements.account_ledger(db, ctx.shop_id, party_id, date_from, date_to)
    ur = lang == "ur"
    if format == "pdf":
        page = statements.ledger_html(db, ctx.shop_id, led, ur)
        return Response(content=page, media_type="text/html; charset=utf-8")
    head, rows = statements.ledger_flat(led, ur)
    name = f"ledger-{led['party'].phone or led['party'].name}"
    figures = [(k, led[k]) for k in ("opening", "debit", "credit", "closing")]
    return _file(
        format, ctx, db, None, name, head, rows, sums=figures, own_total=True, person=led["party"]
    )


@router.get("/general-ledger")
def general_ledger(
    ctx: Reports,
    db: DB,
    account: str,
    format: Fmt = "pdf",
    lang: Lang = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    """owner 2026-11-18 (ADR-104): one account's general ledger for a period"""
    from app.modules.reports import general_ledger as gl

    d_to = date_to or shop_today()
    d_from = date_from or d_to.replace(day=1)
    g = gl.ledger(db, ctx.shop_id, account, d_from, d_to, offset=0, limit=gl.MAX_ROWS)
    head, rows = gl.flat(g)
    name = g["account"].get("name") or account.replace(":", "-").replace("_", " ")
    title = f"General ledger · {name} · {d_from:%d-%m-%Y} – {d_to:%d-%m-%Y}"
    figures = [(k, g[k]) for k in ("opening", "debit", "credit", "closing")]
    return _file(format, ctx, db, lang, "general-ledger", head, rows, title, sums=figures)


@router.get("/stock-cost")
def stock_cost(ctx: Ctx, db: DB, format: Fmt = "pdf", lang: Lang = None):
    """owner 2026-11-18 (ADR-103): stock in hand, item wise — brand, model + memory, quantity,
    unit price and cost, a total per brand and a grand total (asking price without cost rights)"""
    from app.modules.exports import statements

    s = statements.stock_items(db, ctx.shop_id, ctx.can(Cap.VIEW_COST))
    ur = lang == "ur"
    if format == "pdf":
        page = statements.stock_html(db, ctx.shop_id, s, ur)
        return Response(content=page, media_type="text/html; charset=utf-8")
    head, rows = statements.stock_flat(s, ur)
    return _file(format, ctx, db, None, "stock-item-wise", head, rows)


@router.get("/sales.csv")
@router.get("/sales")
def sales(
    ctx: Reports,
    db: DB,
    format: Fmt = "csv",
    lang: Lang = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    stmt = (
        select(Invoice, Party.name)
        .outerjoin(Party, Party.id == Invoice.party_id)
        .where(Invoice.shop_id == ctx.shop_id)
    )
    if date_from:
        stmt = stmt.where(Invoice.date >= date_from)
    if date_to:
        stmt = stmt.where(Invoice.date <= date_to)
    rows = db.execute(stmt.order_by(Invoice.date, Invoice.no)).all()
    return _file(
        format,
        ctx,
        db,
        lang,
        "sales",
        [
            "Invoice",
            "Date",
            "Customer",
            "Subtotal",
            "Discount",
            "Tax",
            "Total",
            "Paid",
            "Returned",
            "Cost",
            "Profit",
            "Status",
        ],
        (
            [
                i.no,
                i.date,
                n or "Cash",
                i.subtotal,
                i.discount,
                i.tax_amount,
                i.total,
                i.paid,
                i.returned_total,
                i.cost_total,
                i.total - i.tax_amount - i.cost_total,
                i.status,
            ]
            for i, n in rows
        ),
    )


@router.get("/purchases.csv")
@router.get("/purchases")
def purchases(
    ctx: Reports,
    db: DB,
    format: Fmt = "csv",
    lang: Lang = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    stmt = (
        select(Purchase, Party.name)
        .join(Party, Party.id == Purchase.party_id)
        .where(Purchase.shop_id == ctx.shop_id)
    )
    if date_from:
        stmt = stmt.where(Purchase.date >= date_from)
    if date_to:
        stmt = stmt.where(Purchase.date <= date_to)
    rows = db.execute(stmt.order_by(Purchase.date, Purchase.no)).all()
    return _file(
        format,
        ctx,
        db,
        lang,
        "purchases",
        [
            "Purchase",
            "Date",
            "Type",
            "Party",
            "Subtotal",
            "Discount",
            "Total",
            "Paid",
            "Returned",
            "Status",
            "Reference",
        ],
        (
            [
                p.no,
                p.date,
                p.kind,
                n,
                p.subtotal,
                p.discount,
                p.total,
                p.paid,
                p.returned_total,
                p.status,
                p.reference,
            ]
            for p, n in rows
        ),
    )


@router.get("/cash-book")
def cash_book(
    ctx: Ctx,
    db: DB,
    account_id: uuid.UUID,
    format: Fmt = "csv",
    lang: Lang = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    """the chosen account's book as a report page (2026-11-30, ADR-153): the Cash & bank screen made
    its own CSV and printed the screen itself, which the Android app can do neither of. The rows
    are the same ones the screen shows (`ledger.service.cash_book`); owner / manager only, as the
    book is (ADR-142)."""
    from app.core.clock import local_date
    from app.modules.ledger import service as ledger
    from app.modules.ledger.models import CashAccount

    ctx.require(Cap.VIEW_COST)
    book = ledger.cash_book(db, ctx.shop_id, account_id, date_from, date_to)
    account = db.get(CashAccount, account_id)
    rows = [["", "Opening balance", "", "", "", book["opening_balance"]]]
    rows += [
        [
            local_date(x["at"]),
            x["memo"] or "",
            (x["document_type"] or "").replace("_", " ").replace(":", ": ").capitalize(),
            x["in_"] or "",
            x["out"] or "",
            x["balance"],
        ]
        for x in book["rows"]
    ]
    return _file(
        format,
        ctx,
        db,
        lang,
        "cash-book",
        ["Date", "Details", "Type", "Debit (in)", "Credit (out)", "Balance"],
        rows,
        sums=[
            ("in", sum((x["in_"] or Decimal(0) for x in book["rows"]), Decimal(0))),
            ("out", sum((x["out"] or Decimal(0) for x in book["rows"]), Decimal(0))),
        ],
        title=f"Cash book — {account.name}",
    )


@router.get("/cash-days")
def cash_days(
    ctx: Ctx,
    db: DB,
    format: Fmt = "csv",
    lang: Lang = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    account_id: uuid.UUID | None = None,
):
    """cash and bank day by day (ADR-188): the rows the screen shows (`cashdays.service.days`); with
    no account picked, a line for each account under its day"""
    from app.modules.cashdays import service as cashdays

    ctx.require(Cap.VIEW_COST)
    d = cashdays.days(db, ctx.shop_id, date_from, date_to, account_id)
    ur = lang == "ur"
    words = {
        "closed": ("Closed", "بند"),
        "part": ("Partly counted", "کچھ گنا"),
        "open": ("Not closed", "بند نہیں"),
        "notebook": ("From the notebook", "کاپی سے"),
    }
    everything = ("All accounts", "تمام کھاتے")
    rows = []
    for x in d["days"]:
        accounts = x["accounts"]
        lines = [(x, everything[ur])] if len(accounts) != 1 else []
        for y, name in lines + [(a, a["name"]) for a in accounts]:
            rows.append(
                [
                    x["date"],
                    name,
                    y["opening"],
                    y["cash_in"],
                    y["cash_out"],
                    y["expected"],
                    y["counted"],
                    y["difference"],
                    words[x["status"]][ur] if y is x or not lines else "",
                ]
            )
    t = d["totals"]
    return _file(
        format,
        ctx,
        db,
        lang,
        "cash-days",
        [
            "Date",
            "Account",
            "Opening",
            "Money in",
            "Money out",
            "Should be",
            "Counted",
            "Difference",
            "Status",
        ],
        rows,
        sums=[
            ("opening", t["opening"]),
            ("in", t["cash_in"]),
            ("out", t["cash_out"]),
            ("closing", t["expected"]),
        ],
        own_total=True,
        title=f"Cash and bank, day by day — {d['date_from']:%d-%m-%Y} to {d['date_to']:%d-%m-%Y}",
    )


@router.get("/expenses.csv")
@router.get("/expenses")
def expenses(
    ctx: Reports,
    db: DB,
    format: Fmt = "csv",
    lang: Lang = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    stmt = (
        select(Expense, ExpenseCategory.name)
        .join(ExpenseCategory, ExpenseCategory.id == Expense.category_id)
        .where(Expense.shop_id == ctx.shop_id)
    )
    if date_from:
        stmt = stmt.where(Expense.date >= date_from)
    if date_to:
        stmt = stmt.where(Expense.date <= date_to)
    rows = db.execute(stmt.order_by(Expense.date, Expense.no)).all()
    return _file(
        format,
        ctx,
        db,
        lang,
        "expenses",
        ["No", "Date", "Category", "Amount", "Details", "Status"],
        ([e.no, e.date, n, e.amount, e.description, e.status] for e, n in rows),
    )


# ---- the counter reports (same numbers as the screens) -------------------------------------------
def _range(date_from: dt.date | None, date_to: dt.date | None) -> tuple[dt.date, dt.date]:
    today = shop_today()
    return date_from or today.replace(day=1), date_to or today


@router.get("/profit-loss")
def profit_loss(
    ctx: Reports,
    db: DB,
    format: Fmt = "csv",
    lang: Lang = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    d_from, d_to = _range(date_from, date_to)
    p = rep.profit_and_loss(db, ctx.shop_id, d_from, d_to)
    rows = [
        ["Sold", p["sales"]],
        ["Buying price of what was sold", -p["cogs"]],
        ["Profit on sales", p["gross_profit"]],
        ["Repair income", p["repair_income"]],
        ["Other income", p["other_income"]],
        *[[f"Expense: {k}", -v] for k, v in p["expenses"].items()],
        ["Real profit (after expenses)", p["net_profit"]],
        ["Tax collected", p["tax_collected"]],
        ["Owner took out", p["owner_drawing"]],
    ]
    return _file(
        format,
        ctx,
        db,
        lang,
        "profit-loss",
        ["Item", "Amount"],
        rows,
        f"Profit & loss {d_from} to {d_to}",
        sums=[
            ("sold", p["sales"]),
            ("gross", p["gross_profit"]),
            ("expense", sum(p["expenses"].values(), Decimal(0))),
            ("net", p["net_profit"]),
        ],
        own_total=True,
    )


@router.get("/top-sellers")
def top_sellers(
    ctx: Reports,
    db: DB,
    format: Fmt = "csv",
    lang: Lang = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    d_from, d_to = _range(date_from, date_to)
    cost = ctx.can(Cap.VIEW_COST)
    items = rep.top_sellers(db, ctx.shop_id, d_from, d_to, cost, limit=200)
    header = ["#", "Item", "Sold", "Amount"] + (["Profit"] if cost else [])
    rows = [
        [i, t["name"], t["qty"], t["amount"]] + ([t["profit"]] if cost else [])
        for i, t in enumerate(items, start=1)
    ]
    return _file(
        format, ctx, db, lang, "best-sellers", header, rows, f"Best sellers {d_from} to {d_to}"
    )


@router.get("/day")
def day(
    ctx: Ctx,
    db: DB,
    format: Fmt = "csv",
    lang: Lang = None,
    date: dt.date | None = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    d_from = date_from or date or shop_today()
    if not ctx.can(Cap.VIEW_COST):
        d_from, date_to = shop_today(), None  # a salesman: today only (ADR-072)
    d = rep.day_report(db, ctx.shop_id, d_from, ctx.can(Cap.VIEW_COST), date_to or d_from)
    rows = [
        [
            it["invoice_no"],
            it["name"],
            it["qty"],
            it["party_name"] or "Customer",
            "returned" if it["returned"] else it["how"],
            it["sold_by"],
            it["amount"],
        ]
        for it in d["items"]
    ]
    rows += [
        ["", "Total sold", "", "", "", "", d["sales_total"]],
        ["", "Cash received", "", "", "", "", d["received"]["cash"]],
        [
            "",
            "Easypaisa / JazzCash / bank",
            "",
            "",
            "",
            "",
            d["received"]["easypaisa"] + d["received"]["jazzcash"] + d["received"]["bank"],
        ],
        ["", "Given on udhaar", "", "", "", "", d["udhaar_given"]],
        ["", "Udhaar received", "", "", "", "", d["udhaar_received"]],
        ["", "Given back on returns", "", "", "", "", d["returns_refunded"]],
        ["", "Cut on returns", "", "", "", "", d["returns_kept"]],
        ["", "Money came in", "", "", "", "", d["money_in"]],
        *[
            ["", f"  in: {k.replace('_', ' ')}", "", "", "", "", v]
            for k, v in d["came_in"].items()
            if v
        ],
        ["", "Money went out", "", "", "", "", d["money_out"]],
        *[
            ["", f"  out: {k.replace('_', ' ')}", "", "", "", "", v]
            for k, v in d["went_out"].items()
            if v
        ],
        ["", "Left in hand today", "", "", "", "", d["cash_net"]],
        ["", "Expense", "", "", "", "", d["expenses"]],
    ]
    if d["profit"] is not None:
        rows.append(["", "Profit", "", "", "", "", d["profit"]])
    header = ["Bill", "Item", "Qty", "Customer", "Paid by", "Sold by", "Amount"]
    span = (
        str(d["date_from"])
        if d["date_from"] == d["date_to"]
        else f"{d['date_from']}-to-{d['date_to']}"
    )
    return _file(
        format,
        ctx,
        db,
        lang,
        f"hisaab-{span}",
        header,
        rows,
        f"Hisaab {span.replace('-to-', ' to ')}",
        sums=[
            ("sold", d["sales_total"]),
            ("cash_in", d["received"]["cash"]),
            (
                "online_in",
                d["received"]["easypaisa"] + d["received"]["jazzcash"] + d["received"]["bank"],
            ),
            ("udhaar_given", d["udhaar_given"]),
            ("udhaar_got", d["udhaar_received"]),
            ("in", d["money_in"]),
            ("out", d["money_out"]),
            ("expense", d["expenses"]),
            ("hand", d["cash_net"]),
            ("profit", d["profit"]),
        ],
        own_total=True,
    )


@router.get("/parties/{party_id}/stock-tally")
def party_stock_tally(
    party_id: uuid.UUID,
    ctx: Ctx,
    db: DB,
    format: Fmt = "pdf",
    lang: Lang = None,
    state: str | None = Query(default=None, max_length=60, pattern=r"^[a-z_,]*$"),
    hide: str | None = Query(default=None, max_length=400, pattern=r"^[A-Za-z,]*$"),
):
    """shopkeepers 2026-12-17 (ADR-186): the tally sheet of one dealer's or customer's phones — in
    the shop, sold, returned or sold to them (`state`), without the facts in `hide`. Opened by
    whoever opens that person's khata report; the cost only with VIEW_COST."""
    from app.modules.auth.models import Shop
    from app.modules.exports import options, tally
    from app.modules.units import phonecols

    party = db.get(Party, party_id)
    if party is None or party.shop_id != ctx.shop_id:
        raise NotFound(code="party_not_found")
    ur = lang == "ur"
    o = options.get()
    can_cost = ctx.can(Cap.VIEW_COST) and not (format == "pdf" and o and o.nocost)
    states = phonecols.wanted(state)
    hidden = {x for x in (hide or "").split(",") if x}
    if o and o.nocost:  # what was paid to them says the cost as well
        hidden |= {"paid", "left"}
    if format == "pdf" and not (o and o.msg):
        return tally.person_page(
            ctx, db, party, states=states, hidden=hidden, can_cost=can_cost, ur=ur
        )
    shop = db.get(Shop, ctx.shop_id)
    units = tally.person_units(db, shop, party.id, states=states, can_cost=can_cost, ur=ur)
    head, rows = tally.person_rows(units, hidden, can_cost=can_cost, ur=ur)
    return _file(format, ctx, db, lang, f"stock-tally-{party.phone or party.name}", head, rows, person=party)


@router.get("/stock-tally")
def stock_tally(ctx: Ctx, db: DB, format: Fmt = "pdf", lang: Lang = None, staff: bool = False):
    """owner 2026-11-14 (ADR-075): a sheet to count the stock by hand — A4 print page or Excel.
    `staff=true` (ADR-077) is the staff copy with no money at all. Owner / manager get either; any
    other role only the staff copy, and only after the owner approved their request."""
    from app.core.errors import Forbidden
    from app.modules.exports import tally
    from app.modules.staffaccess.service import has_access

    if not ctx.can(Cap.REPORTS_ALL):
        if not has_access(db, ctx.shop_id, ctx.id, "stock_tally"):
            raise Forbidden(
                code="tally_not_allowed",
                message_en="Ask the owner to allow the stock tally sheet first.",
                message_ur="پہلے مالک سے اسٹاک گنتی شیٹ کی اجازت لیں۔",
            )
        staff = True
    can_cost = ctx.can(Cap.VIEW_COST) and not staff
    if format == "csv":
        data = tally.collect(db, ctx.shop_id, can_cost)
        head = ["Brand", "Model", "IMEI", "IMEI 2", "Serial", "Storage", "Colour", "Status"]
        head += ["Barcode", "Shelf"] + (["Cost"] if can_cost else [])
        head += ([] if staff else ["Asking"]) + ["Found"]
        rows = [
            [
                d["brand_name"],
                d["model_name"],
                d["imei1"],
                d.get("imei2"),
                d.get("serial"),
                d.get("storage_name"),
                d.get("colour_name"),
                d["status"],
                d.get("barcode"),
                d.get("location"),
            ]
            + ([d["cost_price"]] if can_cost else [])
            + ([] if staff else [d["asking_price"]])
            + [""]
            for d in data["phones"]
        ]
        name = "stock-tally-staff" if staff else "stock-tally"
        return _file("csv", ctx, db, lang, name, head, rows)
    if format == "xlsx":
        return tally.workbook(ctx, db, can_cost, lang == "ur", blind=staff)
    return tally.page(ctx, db, can_cost, lang == "ur", blind=staff)


@router.get("/stock-summary")
def stock_summary(ctx: Ctx, db: DB, format: Fmt = "csv", lang: Lang = None):
    s = rep.stock_summary(db, ctx.shop_id, ctx.can(Cap.VIEW_COST))
    rows = [
        [b["name"], m["name"], m["count"], m["value"]] for b in s["brands"] for m in b["models"]
    ]
    rows.append(["Total", "", s["count"], s["value"]])
    value = "Value (buying price)" if s["basis"] == "cost" else "Value (selling price)"
    return _file(
        format,
        ctx,
        db,
        lang,
        "stock-worth",
        ["Brand", "Model", "Phones", value],
        rows,
        "Stock worth",
    )


@router.get("/khata")
def khata(ctx: Ctx, db: DB, format: Fmt = "csv", lang: Lang = None):
    parties = db.scalars(
        select(Party)
        .where(Party.shop_id == ctx.shop_id, Party.is_active.is_(True), Party.balance != 0)
        .order_by(Party.balance.desc())
    ).all()
    rows = [
        [p.name, p.phone, p.balance if p.balance > 0 else "", -p.balance if p.balance < 0 else ""]
        for p in parties
    ]
    rows.append(
        [
            "Total",
            "",
            sum((p.balance for p in parties if p.balance > 0), Decimal(0)),
            -sum((p.balance for p in parties if p.balance < 0), Decimal(0)),
        ]
    )
    header = ["Name", "Phone", "I will get", "I have to give"]
    return _file(format, ctx, db, lang, "udhaar-khata", header, rows, "Udhaar khata")


@router.get("/forecast")
def forecast(ctx: Reports, db: DB, format: Fmt = "csv", lang: Lang = None):
    f = rep.forecast(db, ctx.shop_id, shop_today())
    advice = {"buy_more": "Buy more", "slow": "Not selling", "ok": "OK"}
    rows = [
        [
            m["name"],
            m["sold_30_days"],
            m["in_stock"],
            "" if m["days_left"] is None else m["days_left"],
            advice[m["advice"]],
        ]
        for m in f["models"]
    ]
    rows += [[f"Expected {d['date']}", "", "", "", d["expected"]] for d in f["next_7_days"]]
    header = ["Phone", "Sold in 30 days", "In stock", "Days left", "Advice / expected sale"]
    return _file(
        format, ctx, db, lang, "estimate", header, rows, "Sales estimate (a guess, not a promise)"
    )


@router.get("/partners/{partner_id}/ledger")
def partner_ledger(
    partner_id: uuid.UUID,
    ctx: Reports,
    db: DB,
    format: Fmt = "pdf",
    lang: Lang = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    """ADR-169: one partner's ledger — what he spent for the shop and what he took"""
    from app.modules.expenses import partners

    data = partners.ledger(db, ctx.shop_id, partner_id, date_from, date_to)
    head, rows = partners.sheet(data)
    return _file(
        format,
        ctx,
        db,
        lang,
        "partner-ledger",
        head,
        rows,
        f"Partner ledger — {data['partner']['name']}",
        sums=[("spent", data["spent"]), ("took", data["took"])],
        person=SimpleNamespace(**data["partner"], name_ur=None, whatsapp=None),
    )


@router.get("/old-stock-entries")
def old_stock_entries(
    ctx: Ctx,
    db: DB,
    format: Fmt = "pdf",
    lang: Lang = None,
    q: str | None = Query(default=None, max_length=60),
    category: str | None = Query(default=None, pattern="^(phone|tablet|watch|laptop)$"),
    state: str | None = Query(default=None, pattern="^(held|sold|left|removed)$"),
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    """ADR-168: the list of what was entered as old stock, as the screen's filters hold it"""
    from app.modules.devices import opening

    cost = ctx.can(Cap.VIEW_COST)
    data = opening.entries(
        db, ctx.shop_id, can_cost=cost, q=q, category=category, state=state,
        date_from=date_from, date_to=date_to, limit=5000,
    )
    head, rows = opening.sheet(data, cost)
    return _file(format, ctx, db, lang, "old-stock-entries", head, rows, "Old stock entries")


@router.get("/stock-ageing")
def stock_ageing(ctx: Reports, db: DB, format: Fmt = "csv", lang: Lang = None):
    cost = ctx.can(Cap.VIEW_COST)
    rows = [
        [f"{b['bucket']} days", b["count"]] + ([b["value"]] if cost else [])
        for b in rep.stock_ageing(db, ctx.shop_id, cost)
    ]
    header = ["Days in stock", "Phones"] + (["Value"] if cost else [])
    return _file(format, ctx, db, lang, "old-stock", header, rows, "Old stock")


# ---- owner 2026-10-31: a phone's whole history and a person's whole journey, in every format ----


def _event_words(r: dict) -> str:
    data = r.get("data") or {}
    if r.get("event") == "price_changed":
        return f"asking {data.get('from')} → {data.get('to')}" + (
            f" ({data.get('reason')})" if data.get("reason") else ""
        )
    if r.get("event") == "verified":
        return (
            "ID check skipped: " + str(data.get("reason") or "")
            if data.get("override")
            else "ID check " + str(data.get("result") or "")
        )
    return str(data.get("note") or data.get("reason") or "")


@router.get("/devices/{device_id}/history")
def device_history(device_id: uuid.UUID, ctx: Ctx, db: DB, format: Fmt = "csv", lang: Lang = None):
    """Every row of the phone's story: events, bills, payments and returns, with the money after each."""
    from app.modules.units.service import device_money

    m = device_money(db, ctx.shop_id, device_id, can_cost=ctx.can(Cap.VIEW_COST))
    rows = []
    for r in m["timeline"]:
        kind = r["kind"]
        what = r.get("event") if kind == "event" else kind
        detail = _event_words(r) if kind == "event" else (r.get("reason") or "")
        after = (
            r.get("payable_after")
            if kind in ("purchase", "payment_out")
            else r.get("receivable_after")
            if kind in ("sale", "payment_in")
            else None
        )
        rows.append(
            [
                r["date"].isoformat() if hasattr(r["date"], "isoformat") else str(r["date"]),
                str(what).replace("_", " "),
                r.get("party_name") or "",
                r.get("no") or r.get("doc_no") or "",
                r.get("amount"),
                r.get("upfront")
                if kind in ("purchase", "sale")
                else (r.get("refund") if kind.startswith("return") else None),
                after,
                r.get("user_name") or "",
                detail,
            ]
        )
    d = m["device"]
    return _file(
        format,
        ctx,
        db,
        lang,
        f"history-{d['imei1']}",
        [
            "Date",
            "What",
            "Person",
            "Bill",
            "Amount",
            "Paid now / refund",
            "Left after",
            "By",
            "Details",
        ],
        rows,
        title=f"Phone history · {d.get('brand_name', '')} {d.get('model_name', '')} · {d['imei1']}",
    )


@router.get("/parties/{party_id}/journey")
def party_journey(
    party_id: uuid.UUID,
    ctx: Reports,
    db: DB,
    format: Fmt = "csv",
    lang: Lang = None,
    as_of: dt.date | None = None,
):
    """A person's every dealing up to a day (the Shop Audit journey), as a file."""
    from app.modules.shopaudit.parties import journey

    j = journey(db, ctx.shop_id, party_id, as_of or shop_today(), can_cost=ctx.can(Cap.VIEW_COST))
    rows = [
        [
            t["date"].isoformat() if hasattr(t["date"], "isoformat") else str(t["date"]),
            t["kind"].replace("_", " "),
            t["no"],
            ", ".join(f"{d['label']} {d['imei1']}" for d in t.get("devices") or []),
            t.get("amount"),
            t.get("paid") if t.get("paid") is not None else t.get("refund"),
            t.get("status") or t.get("method") or "",
        ]
        for t in j["timeline"]
    ]
    return _file(
        format,
        ctx,
        db,
        lang,
        f"journey-{j['party']['phone']}",
        ["Date", "What", "No", "Phones", "Amount", "Paid / refund", "Status"],
        rows,
        title=f"Journey · {j['party']['name']}",
    )
