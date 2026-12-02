"""The slip of a return (owner 2026-12-02, ADR-161): an 80 mm slip or an A4 page to hand to the
buyer who brought goods back, or to the seller the shop sent goods back to. It shows what the
return document holds — the items, their bill, the value, the cash that moved, the cut, what went
on the khata — and the khata right after it. Nothing is worked out a second way.

It follows the shop's language (`?lang=` overrides), carries the shop's own header and footer, and
the 80 mm slip ends its style with `THERMAL_INK` (ADR-135). The amounts of a return to a seller
are the shop's costs, so they print only for a login that may see cost."""

import html
import uuid
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import access
from app.core.errors import NotFound
from app.core.permissions import Cap
from app.db.base import ZERO
from app.modules.auth import profile
from app.modules.auth.models import Shop, User
from app.modules.catalogue.models import Brand, Model
from app.modules.devices.models import Device
from app.modules.exports.frame import PRINT_SAFE
from app.modules.ledger.models import CashAccount, LedgerEntry, LedgerGroup
from app.modules.ledger.service import money
from app.modules.parties.models import Party
from app.modules.purchases.models import Purchase, PurchaseLine
from app.modules.returns.models import ReturnDoc, ReturnKind
from app.modules.sales.models import Invoice, InvoiceLine

T = {
    "sale": ("Sale return", "فروخت کی واپسی"),
    "purchase": ("Purchase return", "خرید کی واپسی"),
    "no": ("Return no.", "واپسی نمبر"),
    "date": ("Date", "تاریخ"),
    "bill": ("Against bill", "بل"),
    "from": ("Returned by", "واپس کرنے والا"),
    "to": ("Returned to", "جسے واپس کیا"),
    "phone": ("Phone", "فون"),
    "item": ("Item", "چیز"),
    "sold": ("Sold for", "بیچا"),
    "bought": ("Bought for", "خریدا"),
    "value": ("Value of the return", "واپسی کی مالیت"),
    "refund": ("Cash handed back", "نقد واپس دیا"),
    "got": ("Cash got back", "نقد واپس ملا"),
    "cut": ("Cut", "کٹوتی"),
    "khata": ("Went on the khata", "کھاتے میں گیا"),
    "after": ("Khata after this return", "اس واپسی کے بعد کھاتہ"),
    "owes": ("they owe the shop", "ان کے ذمے"),
    "owed": ("the shop owes them", "دکان کے ذمے"),
    "clear": ("settled", "صاف"),
    "reason": ("Reason", "وجہ"),
    "cond": ("Condition", "حالت"),
    "by": ("Entered by", "درج کیا"),
    "void": ("DELETED", "منسوخ"),
    "sign_them": ("Their signature", "ان کے دستخط"),
    "sign_shop": ("Shop's signature", "دکان کے دستخط"),
    "print": ("Print", "پرنٹ"),
}
REASONS = {
    "changed_mind": ("Changed mind", "ارادہ بدل گیا"),
    "fault": ("Fault", "خرابی"),
    "not_as_told": ("Not as told", "جیسا بتایا ویسا نہیں"),
    "price": ("Price", "قیمت"),
    "another_phone": ("Wants another phone", "دوسرا فون چاہیے"),
    "not_selling": ("Did not sell", "نہیں بکا"),
    "other": ("Other", "دیگر"),
}
COND = {"ok": ("Sound", "ٹھیک"), "damaged": ("Damaged", "خراب")}


def _uuid(v) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(v)) if v else None
    except ValueError:
        return None


def _khata_after(db: Session, r: ReturnDoc) -> Decimal | None:
    """the person's ledger balance right after this return (+ they owe the shop)"""
    g = db.get(LedgerGroup, r.ledger_group_id) if r.ledger_group_id else None
    if g is None:
        return None
    total = db.scalar(
        select(func.coalesce(func.sum(LedgerEntry.debit - LedgerEntry.credit), 0)).where(
            LedgerEntry.shop_id == r.shop_id,
            LedgerEntry.party_id == r.party_id,
            LedgerEntry.at <= g.at,
        )
    )
    return money(total or 0)


def page(
    db: Session, ctx, return_id: uuid.UUID, fmt: str = "thermal", lang: str | None = None
) -> str:
    r = db.get(ReturnDoc, return_id)
    if r is None or r.shop_id != ctx.shop_id:
        raise NotFound(code="return_not_found")
    shop = db.get(Shop, r.shop_id)
    ur = (lang if lang in ("en", "ur") else (shop.default_locale or "ur")) == "ur"
    t = {k: v[1 if ur else 0] for k, v in T.items()}
    e = html.escape
    sale = r.kind == ReturnKind.SALE
    thermal = fmt == "thermal"
    # a return to a seller is at the shop's cost: its amounts are for a login that may see cost
    show = sale or ctx.can(Cap.VIEW_COST)
    party = db.get(Party, r.party_id)
    user = db.get(User, r.created_by) if r.created_by else None
    account = db.get(CashAccount, r.cash_account_id) if r.cash_account_id else None
    bill = db.get(Invoice if sale else Purchase, r.document_id)

    def amt(v) -> str:
        return profile.money(shop, v)

    lines = ""
    for x in r.lines or []:
        d = db.get(Device, _uuid(x.get("device_id"))) if x.get("device_id") else None
        if d is not None:
            b, m = db.get(Brand, d.brand_id), db.get(Model, d.model_id)
            label = f"{b.name if b else ''} {m.name if m else ''}".strip()
            code = d.imei1 or ""
        else:
            label, code = str(x.get("description") or ""), ""
        if sale:
            ln = db.get(InvoiceLine, _uuid(x.get("invoice_line_id")))
            price = ln.line_total if ln else Decimal(str(x.get("line_total") or 0))
        else:
            ln = db.get(PurchaseLine, _uuid(x.get("purchase_line_id")))
            price = ln.net_cost if ln else Decimal(str(x.get("net_cost") or 0))
        code_html = f'<br><small dir="ltr">{e(code)}</small>' if code else ""
        price_html = f'<td class="n">{e(amt(price))}</td>' if show else ""
        lines += f"<tr><td>{e(label)}{code_html}</td>{price_html}</tr>"
    head_price = f'<th class="n">{t["sold" if sale else "bought"]}</th>' if show else ""

    def row(k: str, v: str, strong: bool = False) -> str:
        cls = ' class="row tot"' if strong else ' class="row"'
        return f"<div{cls}><span>{e(k)}</span><b>{v}</b></div>"

    info = row(t["date"], f'<span dir="ltr">{r.date.strftime("%d-%m-%Y")}</span>')
    if bill is not None:
        info += row(
            t["bill"],
            f'<span dir="ltr">{e(r.document_no)} · {bill.date.strftime("%d-%m-%Y")}</span>',
        )
    info += row(t["from" if sale else "to"], e(party.name if party else "-"))
    if party is not None and party.phone:
        info += row(t["phone"], f'<span dir="ltr">{e(party.phone)}</span>')

    to_khata = money(r.amount - r.refund_amount - r.kept_amount)
    sums = ""
    if show:
        sums += row(t["value"], e(amt(r.amount)), strong=True)
        if r.refund_amount:
            where = f" · {e(account.name)}" if account is not None else ""
            sums += row(t["refund" if sale else "got"], e(amt(r.refund_amount)) + where)
        if r.kept_amount:
            sums += row(t["cut"], e(amt(r.kept_amount)))
        if to_khata:
            sums += row(t["khata"], e(amt(to_khata)))
        after = _khata_after(db, r)
        if after is not None and party is not None:
            after = access.party_balance(ctx, party.kinds, after)  # ADR-146
        if after is not None:
            word = t["owes"] if after > ZERO else t["owed"] if after < ZERO else t["clear"]
            figure = f"{e(amt(abs(after)))} " if after != ZERO else ""
            sums += row(t["after"], f"{figure}({e(word)})")

    notes = ""
    why = REASONS.get(r.reason_code or "")
    note = r.reason
    if why and not sale:
        # the return-to-seller form stores its own chosen word before the typed note
        note = note.split(" — ", 1)[1] if note and " — " in note else None
    reason = " — ".join(x for x in (why[1 if ur else 0] if why else None, note) if x)
    if reason:
        notes += row(t["reason"], e(reason))
    cond = COND.get(r.item_condition or "")
    if cond:
        notes += row(t["cond"], e(cond[1 if ur else 0]))
    if user is not None:
        notes += row(t["by"], e(user.name))

    void = f'<div class="void">{t["void"]}</div>' if r.status == "voided" else ""
    sign = (
        ""
        if thermal
        else f'<div class="sign"><span>{t["sign_them"]}</span><span>{t["sign_shop"]}</span></div>'
    )
    width = "72mm" if thermal else "180mm"
    size = "80mm auto" if thermal else "A4"
    base = 12 if thermal else 14
    css = (
        "*{box-sizing:border-box}"
        f"body{{font-family:Arial,'Noto Nastaliq Urdu',sans-serif;margin:0 auto;"
        f"padding:{'3mm' if thermal else '12mm 0'};width:{width};color:#000;font-size:{base}px;"
        f"direction:{'rtl' if ur else 'ltr'}}}"
        f"h1{{font-size:{base + 4}px;margin:0 0 2px}}"
        f"h2{{font-size:{base + 2}px;margin:8px 0 2px;text-align:center}}"
        f".no{{text-align:center;font-family:monospace;font-size:{base + 1}px;font-weight:700;"
        "margin:0 0 6px}"
        ".row{display:flex;justify-content:space-between;gap:8px;padding:2px 0}"
        ".row b{text-align:end}"
        f".tot{{border-top:1px solid #000;margin-top:4px;padding-top:4px;font-size:{base + 2}px}}"
        "table{width:100%;border-collapse:collapse;margin:6px 0}"
        "td,th{padding:4px 0;border-bottom:1px dashed #999;vertical-align:top;text-align:start}"
        "th{border-bottom:1px solid #000}"
        f".n{{text-align:{'left' if ur else 'right'};direction:ltr;white-space:nowrap}}"
        "small{font-size:10px;color:#444}"
        ".void{border:2px solid #000;font-weight:800;text-align:center;margin:6px 0;padding:3px}"
        ".foot{margin-top:8px;text-align:center}"
        ".sign{display:flex;justify-content:space-between;margin-top:22mm}"
        ".sign span{border-top:1px solid #000;padding-top:4px;width:40%;text-align:center}"
        f"@page{{size:{size};margin:{'0' if thermal else '10mm'}}}"
        "@media print{button{display:none}}"
    ) + (profile.THERMAL_INK if thermal else PRINT_SAFE)
    lang_attr, direction = ("ur", "rtl") if ur else ("en", "ltr")
    title = t["sale" if sale else "purchase"]
    return (
        f'<!doctype html><html lang="{lang_attr}" dir="{direction}"><head><meta charset="utf-8">'
        f"<title>{e(r.no)}</title><style>{css}</style></head><body>"
        f"{profile.header_html(shop, ur, thermal)}"
        f'<h2>{e(title)}</h2><div class="no" dir="ltr">{e(r.no)}</div>{void}{info}'
        f"<table><thead><tr><th>{t['item']}</th>{head_price}</tr></thead>"
        f"<tbody>{lines}</tbody></table>{sums}{notes}{sign}"
        f'<div class="foot">{profile.footer_html(shop, ur)}</div>'
        f'<button onclick="print()">{t["print"]}</button></body></html>'
    )
