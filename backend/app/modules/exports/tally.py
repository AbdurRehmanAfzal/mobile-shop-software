"""Stock tally sheet (owner 2026-11-14, ADR-075): one report to count the stock by hand.

The print page fits A4 portrait (the app's PDF and the browser's print both use it): a header with
the shop, the date and who printed it; the figures (phones on hand, in the shop / out, faulty,
reserved, value, items, to get / to give, cash and bank for the owner); counts by brand and by model;
then every phone, brand by brand and model by model, two lines per phone so every field fits, with
a box to tick and a space to write; the items; and signature lines. The Excel has the same as a
Summary sheet, a Phones sheet with one column per field and a "Found" column, and an Items sheet,
set to print A4 landscape one page wide. Read-only: nothing is written.

The staff copy (owner 2026-11-14, ADR-077, `blind=True`) is the same sheet with no money at all:
no cost, no asking, no value, no to get / to give and no cash — only what to count. Who a phone was
bought from shows on every copy by name (owner 2026-11-17, ADR-093); the seller's phone number only
on the owner's / manager's."""

import datetime as dt
import html
import io
from collections import defaultdict
from decimal import Decimal

from fastapi.responses import Response
from sqlalchemy import select

from app.core.clock import now as shop_now
from app.core.clock import today as shop_today
from app.db.base import ZERO
from app.db.refs import user_name
from app.modules.devices import service as devices
from app.modules.devices.state import DeviceStatus
from app.modules.devices.types import cpid_label, lock_text
from app.modules.exports import tones
from app.modules.ledger.service import money
from app.modules.parties.models import Party

HELD = (
    DeviceStatus.IN_STOCK,
    DeviceStatus.FAULTY,
    DeviceStatus.IN_REPAIR,
    DeviceStatus.WITH_CUSTOMER_FOR_APPROVAL,
    DeviceStatus.ON_LOAN,
)
IN_SHOP = (DeviceStatus.IN_STOCK, DeviceStatus.FAULTY)

W = {
    "title": ("Stock tally sheet", "اسٹاک گنتی شیٹ"),
    "title_staff": ("Stock tally sheet (staff copy)", "اسٹاک گنتی شیٹ (عملے کی کاپی)"),
    "printed": ("Printed", "چھپی"),
    "by": ("by", "از"),
    "phones": ("Phones on hand", "موجود موبائل"),
    "in_shop": ("In the shop", "دکان میں"),
    "out": ("Out (repair / approval / loan)", "باہر (مرمت / پسند / امانت)"),
    "faulty": ("Faulty", "خراب"),
    "reserved": ("Reserved", "ریزرو"),
    "inspection": ("ID check / lock pending", "شناخت / لاک باقی"),
    "value_cost": ("Phones at cost", "موبائل قیمتِ خرید پر"),
    "value_asking": ("Phones at asking", "موبائل قیمتِ فروخت پر"),
    "items": ("Items (pieces)", "آئٹمز (عدد)"),
    "items_value": ("Items at cost", "آئٹمز قیمتِ خرید پر"),
    "to_get": ("To get (lena)", "لینا ہے"),
    "to_give": ("To give (dena)", "دینا ہے"),
    "cash": ("Cash + bank now", "نقد + بینک ابھی"),
    "by_brand": ("By brand", "برانڈ کے حساب سے"),
    "by_model": ("By model", "ماڈل کے حساب سے"),
    "brand": ("Brand", "برانڈ"),
    "model": ("Model", "ماڈل"),
    "count": ("Phones", "موبائل"),
    "cost": ("Cost", "قیمتِ خرید"),
    "asking": ("Asking", "قیمتِ فروخت"),
    "detail": ("Every phone", "ہر موبائل"),
    "found": ("Found", "ملا"),
    "ids": ("IMEI / IMEI 2 / Serial", "IMEI / IMEI 2 / سیریل"),
    "spec": ("Storage · RAM / Colour", "اسٹوریج · RAM / رنگ"),
    "cond": ("Condition · Grade / PTA · SIM lock", "حالت · گریڈ / PTA · سم لاک"),
    "battery": ("Battery / Region · SIM", "بیٹری / ریجن · سم"),
    "code": ("Barcode / Shelf", "بارکوڈ / شیلف"),
    "status": ("Status / Days", "حالت / دن"),
    "price": ("Cost / Asking", "خرید / فروخت"),
    "note": ("Note", "نوٹ"),
    "items_title": ("Items (accessories)", "آئٹمز"),
    "item": ("Item", "آئٹم"),
    "sku": ("SKU", "SKU"),
    "qty": ("In books", "ریکارڈ میں"),
    "counted": ("Counted", "گنے"),
    "counted_by": ("Counted by", "گنتی کرنے والا"),
    "checked_by": ("Checked by", "چیک کرنے والا"),
    "date": ("Date", "تاریخ"),
    "total": ("Total", "کل"),
    "sold_to": ("Sold to them", "انہیں بیچے"),
    "sold": ("Sold", "بکے"),
    "returned": ("Returned", "واپس"),
    "other": ("Moved", "منتقل"),
    "value_sold": ("Sold for", "بکے"),
    "person": ("Phones of", "فون:"),
    "left": ("Left to pay", "باقی"),
    "none": ("No phones on hand.", "کوئی موبائل موجود نہیں۔"),
}
STATUS = {
    "in_stock": ("In stock", "اسٹاک میں"),
    "faulty": ("Faulty", "خراب"),
    "in_repair": ("In repair", "مرمت میں"),
    "with_customer_for_approval": ("On approval", "پسند کے لیے"),
    "on_loan": ("On loan", "امانت"),
}
COND = {"box_pack": "Box pack", "open_box": "Open box", "used": "Used", "patched": "Patched"}
PTA = {"pta_approved": "PTA", "non_pta": "Non-PTA", "jv": "JV", "cpid": "CP ID", "unknown": ""}


def _one_name(phones: list[dict]) -> list[dict]:
    """ADR-125: a model saved twice is one block of the tally"""
    from app.modules.catalogue.service import tidy_model_names

    tidy_model_names(phones)
    return phones


def _w(k: str, ur: bool) -> str:
    return W[k][1 if ur else 0]


def _days(at) -> int | None:
    if not at:
        return None
    d = at.date() if isinstance(at, dt.datetime) else at
    return max(0, (shop_today() - d).days)


def collect(db, shop_id, can_cost: bool) -> dict:
    """everything the sheet shows, once, for the page and the Excel"""
    from app.modules.accessories.models import Accessory
    from app.modules.reports import service as rep

    rows = devices.list_devices(
        db, shop_id, status=None, condition=None, pta_status=None, brand_id=None, q=None, limit=5000
    )
    phones = _one_name([d for d in rows if d["status"] in HELD])
    phones.sort(key=lambda d: (d["brand_name"] or "", d["model_name"] or "", d["imei1"] or ""))
    st = devices.stock_status(db, shop_id, category=None, can_cost=can_cost)
    items = db.scalars(
        select(Accessory)
        .where(Accessory.shop_id == shop_id, Accessory.is_active.is_(True), Accessory.qty != 0)
        .order_by(Accessory.name)
    ).all()
    balances = db.scalars(
        select(Party.balance).where(
            Party.shop_id == shop_id, Party.is_active.is_(True), Party.balance != 0
        )
    ).all()
    dash = rep.dashboard(db, shop_id, can_cost) if can_cost else None
    brands: dict[str, dict] = {}
    models: dict[tuple[str, str], dict] = {}
    for d in phones:
        b = brands.setdefault(
            d["brand_name"], {"count": 0, "in_shop": 0, "cost": ZERO, "asking": ZERO}
        )
        m = models.setdefault(
            (d["brand_name"], d["model_name"]), {"count": 0, "cost": ZERO, "asking": ZERO}
        )
        for x in (b, m):
            x["count"] += 1
            x["cost"] += d["cost_price"] or ZERO
            x["asking"] += d["asking_price"] or ZERO
        if d["status"] in IN_SHOP:
            b["in_shop"] += 1
    return {
        "phones": phones,
        "brands": brands,
        "models": models,
        "status": st,
        "items": items,
        "to_get": money(sum((b for b in balances if b > 0), ZERO)),
        "to_give": money(-sum((b for b in balances if b < 0), ZERO)),
        "cash": dash["cash_in_hand"] if dash else None,
        "value_cost": money(sum((d["cost_price"] or ZERO for d in phones), ZERO)),
        "value_asking": money(sum((d["asking_price"] or ZERO for d in phones), ZERO)),
        "items_pieces": sum(i.qty for i in items),
        "items_value": money(sum((i.avg_cost * i.qty for i in items), ZERO)),
    }


def _n(v) -> str:
    if v is None or v == "":
        return ""
    return f"{Decimal(v):,.0f}"


CSS = (
    """
@page { size: A4 portrait; margin: 9mm; }
* { box-sizing: border-box; }
body { font-family: Manrope, 'Noto Nastaliq Urdu', Arial, sans-serif; color: #111; margin: 0; font-size: 10px; }
body.ur { font-family: 'Noto Nastaliq Urdu', Manrope, Arial, sans-serif; }
.n, .mono { font-family: Manrope, Arial, sans-serif; font-variant-numeric: tabular-nums; }
.mono { letter-spacing: .02em; }
.top { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #111; padding-bottom: 6px; }
.top h1 { font-size: 18px; margin: 0; } .top .sub { color: #444; font-size: 10.5px; margin-top: 2px; }
.top .right { text-align: end; font-size: 10.5px; } .top .right b { font-size: 14px; display: block; }
.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin: 8px 0; }
.st { border: 1px solid #999; border-radius: 4px; padding: 4px 6px; display: flex; flex-direction: column; }
.st span { font-size: 9px; color: #333; } .st b { font-size: 13px; }
.two { display: grid; grid-template-columns: 1fr 1.3fr; gap: 8px; }
h2 { font-size: 13px; margin: 10px 0 4px; } h2 span, h3 span, h4 span { color: #555; font-weight: 600; }
h3.brand { font-size: 13px; margin: 10px 0 2px; padding: 3px 6px; background: #111; color: #fff; break-after: avoid; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h3.brand span { color: #ddd; }
.model h4 { font-size: 11px; margin: 6px 0 2px; break-after: avoid; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #999; padding: 2px 4px; vertical-align: top; text-align: start; line-height: 1.25; }
th { background: #eee; font-size: 9px; }
td.n, th.n { text-align: end; white-space: nowrap; }
.list tr { break-inside: avoid; }
.list thead { display: table-header-group; }
.mu { color: #555; }
"""
    + tones.CSS
    + """
td.box, th.box { width: 30px; text-align: center; }
td.box span { display: inline-block; width: 13px; height: 13px; border: 1.5px solid #111; border-radius: 2px; }
td.note, th.note { width: 70px; } td.counted { width: 60px; }
.sign { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 22px; break-inside: avoid; }
.sign div { border-top: 1px solid #111; padding-top: 3px; font-size: 10px; }
"""
)


def page(ctx, db, can_cost: bool, ur: bool, blind: bool = False) -> Response:
    can_cost = can_cost and not blind
    ask = not blind
    title = _w("title_staff" if blind else "title", ur)
    from app.modules.auth.models import Shop

    shop = db.get(Shop, ctx.shop_id)
    cp = cpid_label(shop)
    data = collect(db, ctx.shop_id, can_cost)
    e = html.escape
    st = data["status"]["units"]
    out = st["in_repair"] + st["approval"] + st["on_loan"]
    now = shop_now().strftime("%d-%m-%Y %I:%M %p")
    who = user_name(db, ctx.id) or ""

    def stat(k: str, v, money_: bool = False) -> str:
        val = _n(v) if money_ else e(str(v))
        return f'<div class="st"><span>{e(_w(k, ur))}</span><b class="n">{val}</b></div>'

    stats = [
        stat("phones", st["on_hand"]),
        stat("in_shop", st["on_hand"] - out),
        stat("out", out),
        stat("faulty", st["faulty"]),
        stat("reserved", st["reserved"]),
        stat("inspection", st["inspection"]),
        stat("value_asking", data["value_asking"], True),
        stat("items", data["items_pieces"]),
        stat("to_get", data["to_get"], True),
        stat("to_give", data["to_give"], True),
    ]
    if blind:
        stats = [x for i, x in enumerate(stats) if i not in (6, 8, 9)]
    if can_cost:
        stats[6:6] = [stat("value_cost", data["value_cost"], True)]
        stats.append(stat("items_value", data["items_value"], True))
        stats.append(stat("cash", data["cash"], True))

    cost_th = f'<th class="n">{e(_w("cost", ur))}</th>' if can_cost else ""
    ask_th = f'<th class="n">{e(_w("asking", ur))}</th>' if ask else ""
    brand_rows = "".join(
        f"<tr><td>{e(b or '')}</td><td class='n'>{v['count']}</td><td class='n'>{v['in_shop']}</td>"
        + (f"<td class='n'>{_n(v['cost'])}</td>" if can_cost else "")
        + (f"<td class='n'>{_n(v['asking'])}</td>" if ask else "")
        + "</tr>"
        for b, v in sorted(data["brands"].items(), key=lambda x: (-x[1]["count"], x[0] or ""))
    )
    model_rows = "".join(
        f"<tr><td>{e(b or '')} {e(m or '')}</td><td class='n'>{v['count']}</td>"
        + (f"<td class='n'>{_n(v['cost'])}</td>" if can_cost else "")
        + (f"<td class='n'>{_n(v['asking'])}</td>" if ask else "")
        + "</tr>"
        for (b, m), v in sorted(
            data["models"].items(), key=lambda x: (x[0][0] or "", x[0][1] or "")
        )
    )

    # every phone: brand → model, two lines a phone
    by_model: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for d in data["phones"]:
        by_model[(d["brand_name"], d["model_name"])].append(d)
    head = (
        f"<thead><tr><th class='box'>{e(_w('found', ur))}</th><th class='n'>#</th>"
        f"<th>{e(_w('ids', ur))}</th><th>{e(_w('spec', ur))}</th><th>{e(_w('cond', ur))}</th>"
        f"<th>{e(_w('battery', ur))}</th><th>{e(_w('code', ur))}</th><th>{e(_w('status', ur))}</th>"
        + (
            f"<th class='n'>{e(_w('price', ur))}</th>"
            if can_cost
            else f"<th class='n'>{e(_w('asking', ur))}</th>"
            if ask
            else ""
        )
        + f"<th class='note'>{e(_w('note', ur))}</th></tr></thead>"
    )
    blocks = []
    last_brand = None
    k = 0
    for (b, m), ds in by_model.items():
        if b != last_brand:
            bv = data["brands"][b]
            blocks.append(f'<h3 class="brand">{e(b or "")} <span>· {bv["count"]}</span></h3>')
            last_brand = b
        trs = []
        for d in ds:
            k += 1
            ids = "<br>".join(e(x) for x in (d["imei1"], d.get("imei2"), d.get("serial")) if x)
            spec1 = " · ".join(
                x
                for x in (
                    d.get("storage_name"),
                    f"{d['ram_gb']}GB RAM" if d.get("ram_gb") else None,
                )
                if x
            )
            lock = (
                ""
                if not d.get("sim_lock")
                else "Unlocked"
                if d["sim_lock"] == "unlocked"
                else " ".join(x for x in ("Locked", d.get("sim_lock_carrier")) if x)
            )
            cond1 = " · ".join(
                x
                for x in (
                    COND.get(d["condition"], d["condition"]),
                    d.get("grade"),
                    lock_text(d.get("lock_type"), ur),
                )
                if x
            )
            pta_txt = cp if d["pta_status"] == "cpid" else PTA.get(d["pta_status"], d["pta_status"])
            cond2 = " · ".join(x for x in (pta_txt, lock) if x)
            bat1 = f"{d['battery_health']}%" if d.get("battery_health") else ""
            if d.get("battery_cycles") is not None:
                bat1 = " · ".join(x for x in (bat1, f"{d['battery_cycles']} cyc") if x)
            bat2 = " · ".join(x for x in (d.get("region_code"), d.get("sim_type")) if x)
            stat_ = STATUS.get(d["status"], (d["status"], d["status"]))[1 if ur else 0]
            faults = ", ".join(d.get("faults") or [])
            price = (
                f"{_n(d['cost_price'])}<br>{_n(d['asking_price'])}"
                if can_cost
                else _n(d["asking_price"])
            )
            # owner 2026-11-17 (ADR-093): bought from — the name on every copy, the phone only on
            # the owner's / manager's
            seller = " · ".join(
                x
                for x in (
                    d.get("source_party_name"),
                    d.get("source_party_phone") if can_cost and not blind else None,
                )
                if x
            )
            seller_html = f"<br><span class='mu'>{e(seller)}</span>" if seller else ""
            price_td = f"<td class='n'>{price}</td>" if ask else ""
            trs.append(
                f"<tr><td class='box'><span></span></td><td class='n'>{k}</td>"
                f"<td class='mono'>{ids}</td>"
                f"<td>{e(spec1)}<br><span class='mu'>{e(d.get('colour_name') or '')}</span></td>"
                f"<td>{e(cond1)}<br><span class='mu'>{e(cond2)}</span></td>"
                f"<td>{e(bat1)}<br><span class='mu'>{e(bat2)}</span></td>"
                f"<td class='mono'>{e(d.get('barcode') or '')}<br><span class='mu'>{e(d.get('location') or '')}</span></td>"
                f"<td><span class='{tones.word(STATUS.get(d['status'], (d['status'],))[0])}'>{e(stat_)}</span>{(' · ' + e(faults)) if faults else ''}<br><span class='mu'>{_days(d.get('first_seen_at') or d.get('last_event_at')) or 0}d</span>{seller_html}</td>"
                f"{price_td}<td class='note'></td></tr>"
            )
        blocks.append(
            f'<div class="model"><h4>{e(m or "")} <span>· {len(ds)}</span></h4>'
            f"<table class='list'>{head}<tbody>{''.join(trs)}</tbody></table></div>"
        )

    item_rows = "".join(
        f"<tr><td class='box'><span></span></td><td>{e(i.name)}</td><td class='mono'>{e(i.sku)}</td>"
        f"<td class='n'>{i.qty}</td><td class='counted'></td>"
        + (f"<td class='n'>{_n(i.avg_cost * i.qty)}</td>" if can_cost else "")
        + "</tr>"
        for i in data["items"]
    )
    items_html = (
        f"<h2>{e(_w('items_title', ur))} <span>· {len(data['items'])}</span></h2>"
        f"<table class='list'><thead><tr><th class='box'>{e(_w('found', ur))}</th><th>{e(_w('item', ur))}</th>"
        f"<th>{e(_w('sku', ur))}</th><th class='n'>{e(_w('qty', ur))}</th><th>{e(_w('counted', ur))}</th>"
        + (f"<th class='n'>{e(_w('cost', ur))}</th>" if can_cost else "")
        + f"</tr></thead><tbody>{item_rows}</tbody></table>"
        if data["items"]
        else ""
    )
    addr = (
        " · ".join(
            x
            for x in (shop.address, shop.city, shop.phone, f"NTN {shop.ntn}" if shop.ntn else None)
            if x
        )
        if shop
        else ""
    )
    page_html = f"""<!doctype html><html lang="{"ur" if ur else "en"}" dir="{"rtl" if ur else "ltr"}"><head><meta charset="utf-8">
<title>{e(title)} {shop_today().isoformat()}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;700;800&family=Noto+Nastaliq+Urdu&display=swap">
<style>{CSS}</style></head><body class="{"ur" if ur else ""}">
<div class="top"><div><h1>{e(shop.name if shop else "")}</h1>
<div class="sub">{e(addr)}</div></div>
<div class="right"><b>{e(title)}</b>{e(_w("printed", ur))} {e(now)}{(" " + e(_w("by", ur)) + " " + e(who)) if who else ""}</div></div>
<div class="stats">{"".join(stats)}</div>
<div class="two">
<div><h2>{e(_w("by_brand", ur))}</h2><table><thead><tr><th>{e(_w("brand", ur))}</th><th class="n">{e(_w("count", ur))}</th><th class="n">{e(_w("in_shop", ur))}</th>{cost_th}{ask_th}</tr></thead><tbody>{brand_rows}</tbody></table></div>
<div><h2>{e(_w("by_model", ur))}</h2><table><thead><tr><th>{e(_w("model", ur))}</th><th class="n">{e(_w("count", ur))}</th>{cost_th}{ask_th}</tr></thead><tbody>{model_rows}</tbody></table></div>
</div>
<h2>{e(_w("detail", ur))} <span>· {len(data["phones"])}</span></h2>
{"".join(blocks) if blocks else f"<p>{e(_w('none', ur))}</p>"}
{items_html}
<div class="sign"><div>{e(_w("counted_by", ur))}</div><div>{e(_w("checked_by", ur))}</div><div>{e(_w("date", ur))}</div></div>
</body></html>"""
    return Response(content=page_html, media_type="text/html; charset=utf-8")


def workbook(ctx, db, can_cost: bool, ur: bool, blind: bool = False) -> Response:
    can_cost = can_cost and not blind
    ask = not blind
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.worksheet.properties import PageSetupProperties

    from app.modules.auth.models import Shop

    shop = db.get(Shop, ctx.shop_id)
    cp = cpid_label(shop)
    data = collect(db, ctx.shop_id, can_cost)
    st = data["status"]["units"]
    out = st["in_repair"] + st["approval"] + st["on_loan"]
    bold = Font(bold=True)
    head_fill = PatternFill("solid", fgColor="E6E2DA")
    thin = Side(style="thin", color="999999")
    box = Border(left=thin, right=thin, top=thin, bottom=thin)
    w = lambda k: _w(k, ur)

    def setup(ws, landscape: bool, title_rows: str | None = None):
        ws.page_setup.paperSize = ws.PAPERSIZE_A4
        ws.page_setup.orientation = "landscape" if landscape else "portrait"
        ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
        ws.page_setup.fitToWidth = 1
        ws.page_setup.fitToHeight = 0
        ws.print_options.gridLines = True
        ws.page_margins.left = ws.page_margins.right = 0.3
        ws.page_margins.top = ws.page_margins.bottom = 0.4
        if title_rows:
            ws.print_title_rows = title_rows

    def header_row(ws, row: int, values: list):
        ws.append(values)
        for c in ws[row]:
            c.font = bold
            c.fill = head_fill
            c.border = box

    wb = Workbook()
    s = wb.active
    s.title = "Summary"
    s.append([shop.name if shop else ""])
    s["A1"].font = Font(bold=True, size=14)
    s.append(
        [
            " · ".join(
                x
                for x in (
                    (shop.address if shop else None),
                    (shop.city if shop else None),
                    (shop.phone if shop else None),
                )
                if x
            )
        ]
    )
    s.append(
        [
            w("title_staff" if blind else "title"),
            f"{w('printed')} {shop_now().strftime('%d-%m-%Y %I:%M %p')}",
            user_name(db, ctx.id) or "",
        ]
    )
    s.append([])
    figures = [
        (w("phones"), st["on_hand"]),
        (w("in_shop"), st["on_hand"] - out),
        (w("out"), out),
        (w("faulty"), st["faulty"]),
        (w("reserved"), st["reserved"]),
        (w("inspection"), st["inspection"]),
    ]
    if can_cost:
        figures.append((w("value_cost"), float(data["value_cost"])))
    if ask:
        figures.append((w("value_asking"), float(data["value_asking"])))
    figures.append((w("items"), data["items_pieces"]))
    if can_cost:
        figures.append((w("items_value"), float(data["items_value"])))
    if ask:
        figures += [
            (w("to_get"), float(data["to_get"])),
            (w("to_give"), float(data["to_give"])),
        ]
    if can_cost and data["cash"] is not None:
        figures.append((w("cash"), float(data["cash"])))
    for k, v in figures:
        s.append([k, v])
        s.cell(row=s.max_row, column=1).font = bold
    s.append([])
    r = s.max_row + 1
    header_row(
        s,
        r,
        [w("brand"), w("count"), w("in_shop")]
        + ([w("cost")] if can_cost else [])
        + ([w("asking")] if ask else []),
    )
    for b, v in sorted(data["brands"].items(), key=lambda x: (-x[1]["count"], x[0] or "")):
        s.append(
            [b, v["count"], v["in_shop"]]
            + ([float(v["cost"])] if can_cost else [])
            + ([float(v["asking"])] if ask else [])
        )
    s.append([])
    r = s.max_row + 1
    header_row(
        s,
        r,
        [w("brand"), w("model"), w("count")]
        + ([w("cost")] if can_cost else [])
        + ([w("asking")] if ask else []),
    )
    for (b, m), v in sorted(data["models"].items(), key=lambda x: (x[0][0] or "", x[0][1] or "")):
        s.append(
            [b, m, v["count"]]
            + ([float(v["cost"])] if can_cost else [])
            + ([float(v["asking"])] if ask else [])
        )
    for col, width in zip("ABCDE", (34, 26, 14, 16, 16), strict=False):
        s.column_dimensions[col].width = width
    setup(s, landscape=False)

    p = wb.create_sheet("Phones")
    cols = (
        [
            w("found"),
            "#",
            "Brand",
            "Model",
            "IMEI",
            "IMEI 2",
            "Serial",
            "Storage",
            "RAM (GB)",
            "Colour",
            "Condition",
            "Grade",
            "PTA",
            "SIM lock",
            "Battery %",
            "Cycles",
            "Region",
            "SIM",
            "Barcode",
            "Shelf",
        ]
        + ["Bought from"]
        + (["Seller phone"] if can_cost and ask else [])
        + [
            "Status",
            "Faults",
            "Days",
        ]
        + (["Cost"] if can_cost else [])
        + (["Asking"] if ask else [])
        + [w("note")]
    )
    header_row(p, 1, cols)
    for i, d in enumerate(data["phones"], start=1):
        lock = (
            None
            if not d.get("sim_lock")
            else "Unlocked"
            if d["sim_lock"] == "unlocked"
            else " ".join(x for x in ("Locked", d.get("sim_lock_carrier")) if x)
        )
        p.append(
            [
                "",
                i,
                d["brand_name"],
                d["model_name"],
                d["imei1"],
                d.get("imei2"),
                d.get("serial"),
                d.get("storage_name"),
                d.get("ram_gb"),
                d.get("colour_name"),
                " · ".join(
                    x
                    for x in (
                        COND.get(d["condition"], d["condition"]),
                        lock_text(d.get("lock_type")),
                    )
                    if x
                ),
                d.get("grade"),
                cp if d["pta_status"] == "cpid" else PTA.get(d["pta_status"], d["pta_status"]),
                lock,
                d.get("battery_health"),
                d.get("battery_cycles"),
                d.get("region_code"),
                d.get("sim_type"),
                d.get("barcode"),
                d.get("location"),
            ]
            + [d.get("source_party_name")]
            + ([d.get("source_party_phone")] if can_cost and ask else [])
            + [
                STATUS.get(d["status"], (d["status"],))[0],
                ", ".join(d.get("faults") or []) or None,
                _days(d.get("first_seen_at") or d.get("last_event_at")),
            ]
            + (
                [float(d["cost_price"]) if d["cost_price"] is not None else None]
                if can_cost
                else []
            )
            + ([float(d["asking_price"]) if d["asking_price"] is not None else None] if ask else [])
            + [""]
        )
    for row in p.iter_rows(min_row=2):
        for c in row:
            c.border = box
            c.alignment = Alignment(vertical="top")
    widths = (
        [7, 5, 12, 20, 17, 17, 14, 9, 6, 10, 9, 7, 8, 14, 7, 6, 7, 10, 12, 9]
        + [16]
        + ([14] if can_cost and ask else [])
        + [11, 16, 6]
        + ([10] if can_cost else [])
        + ([10] if ask else [])
        + [18]
    )
    for idx, width in enumerate(widths, start=1):
        p.column_dimensions[p.cell(row=1, column=idx).column_letter].width = width
    p.freeze_panes = "E2"
    p.auto_filter.ref = p.dimensions
    setup(p, landscape=True, title_rows="1:1")

    it = wb.create_sheet("Items")
    header_row(
        it,
        1,
        [w("found"), w("item"), w("sku"), w("qty"), w("counted")]
        + ([w("cost")] if can_cost else []),
    )
    for i in data["items"]:
        it.append(
            ["", i.name, i.sku, i.qty, ""] + ([float(i.avg_cost * i.qty)] if can_cost else [])
        )
    for col, width in zip("ABCDEF", (7, 36, 16, 10, 10, 14), strict=False):
        it.column_dimensions[col].width = width
    setup(it, landscape=False, title_rows="1:1")

    buf = io.BytesIO()
    wb.save(buf)
    stamp = shop_today().isoformat()
    return Response(
        content=buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="stock-tally{"-staff" if blind else ""}-{stamp}.xlsx"'
        },
    )


# ---- one person's sheet (shopkeepers 2026-12-17, ADR-186) ------------------------------------


def person_units(db, shop, party_id, *, states: list[str], can_cost: bool, ur: bool) -> list[dict]:
    """that person's phones in the states asked for, brand by brand, with every fact of each"""
    from app.modules.catalogue.service import name_key
    from app.modules.units import khata, phonecols

    k = khata.party_khata(db, shop.id, party_id, can_cost=can_cost)
    units = phonecols.pick(k["units"], states)
    phonecols.add_facts(db, shop, units, ur)
    units.sort(
        key=lambda u: (
            (u["brand_name"] or "").lower(),
            name_key(u["model_name"] or ""),
            u["imei1"] or "",
        )
    )
    return units


def person_rows(units: list[dict], hidden: set[str], *, can_cost: bool, ur: bool):
    """the same as a plain list (Excel / CSV / the WhatsApp message): one column per fact"""
    from app.modules.units import phonecols as pc

    i = 1 if ur else 0
    parts = [
        p
        for g in (("ids",), *pc.GROUPS)
        for p in g
        if p not in hidden
        and p != "profit"
        and (p != "cost" or can_cost)
        and any(pc.value(u, p, ur) not in (None, "") for u in units)
    ]
    head = [_w("brand", ur), _w("model", ur), "IMEI"]
    for p in parts:
        head += [pc.L[p][i]] + ([_w("date", ur)] if p == "bill" else [])
    rows = []
    for u in units:
        r = [u["brand_name"], u["model_name"], u["imei1"]]
        for p in parts:
            r += [pc.value(u, p, ur)] + ([u["date"].isoformat()] if p == "bill" else [])
        rows.append(r)
    return head, rows


def person_page(
    ctx, db, party, *, states: list[str], hidden: set[str], can_cost: bool, ur: bool
) -> Response:
    """The tally sheet of one dealer or customer: their phones only — in the shop, sold, returned or
    sold to them — with a box to tick, the same facts and the same look as the shop's own sheet. Its
    figures are the khata's (the price on their bill), so it agrees with the full ledger report."""
    from app.modules.auth.models import Shop
    from app.modules.catalogue.service import name_key
    from app.modules.units import phonecols as pc

    shop = db.get(Shop, ctx.shop_id)
    units = person_units(db, shop, party.id, states=states, can_cost=can_cost, ur=ur)
    e = html.escape
    i = 1 if ur else 0
    rs = lambda v: f"{abs(Decimal(v or 0)):,.0f}"
    cells = pc.columns(units, hidden, ur=ur, rs=rs, cost=can_cost, profit=False)
    shown = {p for g in pc.GROUPS for p in g} - hidden
    money_ = [
        p
        for p in ("cost", "asking", "soldFor")
        if p in shown
        and (p != "cost" or can_cost)
        and any(pc.value(u, p, ur) is not None for u in units)
    ]
    total = lambda us, p: sum((Decimal(pc.value(u, p, ur) or 0) for u in us), ZERO)
    name = party.name_ur if ur and party.name_ur else party.name
    title = _w("title", ur)
    only = " + ".join(pc.S[s][i] for s in states)

    stat = lambda label, v, tone="": (
        f'<div class="st"><span>{e(label)}</span><b class="n {tone}">{v}</b></div>'
    )
    stats = [stat(_w("count", ur), len(units))]
    for s in pc.STATES:
        n = sum(1 for u in units if u["state"] == s)
        if n and len(states) != 1:
            stats.append(stat(pc.S[s][i], n))
    stats += [stat(pc.L[p][i], rs(total(units, p))) for p in money_]
    if "left" in shown and any(pc.value(u, "left", ur) is not None for u in units):
        # left on phones sold to them comes to the shop, on phones bought from them it goes out
        sides = {u["state"] == "sold_to" for u in units if pc.value(u, "left", ur)}
        tone = "" if len(sides) != 1 else "t-get" if True in sides else "t-out"
        stats.append(stat(_w("left", ur), rs(total(units, "left")), tone))
    bal = Decimal(party.balance or 0)
    if "balance" not in hidden:
        tone = "t-out" if bal < 0 else "t-get" if bal else ""
        stats.append(stat(_w("to_give" if bal < 0 else "to_get", ur), rs(bal), tone))

    def count_table(label: str, groups: dict) -> str:
        th = "".join(f'<th class="n">{e(pc.L[p][i])}</th>' for p in money_)
        rows = "".join(
            f"<tr><td>{e(k)}</td><td class='n'>{len(us)}</td>"
            + "".join(f"<td class='n'>{rs(total(us, p))}</td>" for p in money_)
            + "</tr>"
            for k, us in groups.values()
        )
        return (
            f"<div><h2>{e(_w('by_' + label, ur))}</h2><table><thead><tr><th>{e(_w(label, ur))}</th>"
            f"<th class='n'>{e(_w('count', ur))}</th>{th}</tr></thead><tbody>{rows}</tbody></table></div>"
        )

    brands: dict = {}
    models: dict = {}
    for u in units:
        b, m = u["brand_name"] or "", u["model_name"] or ""
        brands.setdefault(b.lower(), (b, []))[1].append(u)
        models.setdefault((b.lower(), name_key(m)), (f"{b} {m}".strip(), []))[1].append(u)

    tick = "found" not in hidden
    note = "note" not in hidden
    ids = "ids" not in hidden
    head = (
        "<thead><tr>"
        + (f"<th class='box'>{e(_w('found', ur))}</th>" if tick else "")
        + f"<th class='n'>#</th><th>{'IMEI' + (' / ' + e(pc.L['ids'][i]) if ids else '')}</th>"
        + "".join(f"<th class='{c[3]}'>{c[1]}</th>" for c in cells)
        + (f"<th class='note'>{e(_w('note', ur))}</th>" if note else "")
        + "</tr></thead>"
    )
    blocks, last, n = [], None, 0
    for (b, _m), (_label, us) in models.items():
        if b != last:
            whole, all_ = brands[b]
            blocks.append(f'<h3 class="brand">{e(whole)} <span>· {len(all_)}</span></h3>')
            last = b
        trs = []
        for u in us:
            n += 1
            more = f"<br><small>{e(u['facts']['ids'])}</small>" if ids and u["facts"]["ids"] else ""
            trs.append(
                "<tr>"
                + ("<td class='box'><span></span></td>" if tick else "")
                + f"<td class='n'>{n}</td><td class='mono'>{e(u['imei1'] or '')}{more}</td>"
                + "".join(f"<td class='{c[3]}'>{c[2](u)}</td>" for c in cells)
                + ("<td class='note'></td>" if note else "")
                + "</tr>"
            )
        blocks.append(
            f'<div class="model"><h4>{e(us[0]["model_name"] or "")} <span>· {len(us)}</span></h4>'
            f"<table class='list'>{head}<tbody>{''.join(trs)}</tbody></table></div>"
        )
    addr = " · ".join(x for x in (shop.address, shop.city, shop.phone) if x)
    who = user_name(db, ctx.id) or ""
    body = f"""<!doctype html><html lang="{"ur" if ur else "en"}" dir="{"rtl" if ur else "ltr"}"><head><meta charset="utf-8">
<title>{e(title)} — {e(name)} {shop_today().isoformat()}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;700;800&family=Noto+Nastaliq+Urdu&display=swap">
<style>{CSS}small {{ color: #555; font-size: 9px; }} .l {{ direction: ltr; unicode-bidi: isolate; }} .who {{ display: flex; justify-content: space-between; margin-top: 8px; font-size: 12px; }} .who b {{ font-size: 15px; }}</style></head><body class="{"ur" if ur else ""}">
<div class="top"><div><h1>{e(shop.name)}</h1><div class="sub">{e(addr)}</div></div>
<div class="right"><b>{e(title)}</b>{e(_w("printed", ur))} <span class="l">{e(shop_now().strftime("%d-%m-%Y %I:%M %p"))}</span>{(" " + e(_w("by", ur)) + " " + e(who)) if who else ""}</div></div>
<div class="who"><div>{e(_w("person", ur))} <b>{e(name)}</b> <span class="l">{e(party.phone or "")}</span></div><div>{e(only)}</div></div>
<div class="stats">{"".join(stats)}</div>
{f'<div class="two">{count_table("brand", brands)}{count_table("model", models)}</div>' if units else ""}
<h2>{e(_w("detail", ur))} <span>· {len(units)}</span></h2>
{"".join(blocks) if blocks else f"<p>{e(_w('none', ur))}</p>"}
<div class="sign"><div>{e(_w("counted_by", ur))}</div><div>{e(_w("checked_by", ur))}</div><div>{e(_w("date", ur))}</div></div>
</body></html>"""
    return Response(content=body, media_type="text/html; charset=utf-8")
