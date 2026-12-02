"""The receipt of a software-fee payment (SUB-0001 …), as a page to print: A4 or an 80 mm slip.

One page for both readers (owner 2026-12-02): the shop prints it from Software fees, the provider
from the control room for a payment he recorded himself. It shows what the payment row holds and
the shop's plan; nothing is worked out here. The 80 mm slip ends its style with `THERMAL_INK`
(ADR-135)."""

import html

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.admin.fees import FeePayment
from app.modules.auth.models import Organisation, Shop
from app.modules.auth.profile import THERMAL_INK
from app.modules.plan import billing

T = {
    "title": ("Renewal receipt", "تجدید کی رسید"),
    "from": ("Mobile Shop software", "موبائل شاپ سافٹ ویئر"),
    "no": ("Receipt no.", "رسید نمبر"),
    "shop": ("Shop", "دکان"),
    "plan": ("Package", "پیکج"),
    "amount": ("Amount received", "وصول شدہ رقم"),
    "method": ("Paid through", "ذریعہ"),
    "ref": ("Reference", "حوالہ"),
    "date": ("Date", "تاریخ"),
    "months": ("Months", "مہینے"),
    "until": ("Paid until", "ادا شدہ تک"),
    "dues": ("Against fee still unpaid", "پچھلی باقی فیس میں"),
    "thanks": ("Thank you! Your payment is received.", "شکریہ! آپ کی ادائیگی وصول ہو گئی۔"),
    "help": ("Help", "مدد"),
    "print": ("Print", "پرنٹ"),
}


def shop_of(db: Session, p: FeePayment) -> Shop | None:
    """the shop the payment was made for (the organisation's first shop when none is on the row)"""
    shop = db.get(Shop, p.shop_id) if getattr(p, "shop_id", None) else None
    return shop or db.scalar(
        select(Shop).where(Shop.organisation_id == p.organisation_id).order_by(Shop.created_at)
    )


def page(db: Session, p: FeePayment, ur: bool = False, fmt: str = "a4") -> str:
    e = html.escape
    t = {k: v[1 if ur else 0] for k, v in T.items()}
    org = db.get(Organisation, p.organisation_id)
    shop = shop_of(db, p)
    order = p.package_order if isinstance(p.package_order, dict) else {}
    plan = str(order.get("plan") or (org.plan if org else "") or "-")
    until = org.plan_expires_at.strftime("%d-%m-%Y") if org and org.plan_expires_at else "-"
    paid_on = (p.paid_on or (p.handled_at or p.created_at).date()).strftime("%d-%m-%Y")
    rows = [
        (t["shop"], shop.name if shop else "-"),
        (t["plan"], plan),
        (t["amount"], f"Rs. {p.amount:,.0f}"),
        (t["method"], p.method),
        (t["ref"], p.reference or "-"),
        (t["date"], paid_on),
        *([(t["dues"], f"Rs. {p.to_dues:,.0f}")] if p.to_dues else []),
        (t["months"], str(p.months)),
        (t["until"], until),
    ]
    body = "".join(f"<tr><th>{e(k)}</th><td>{e(v)}</td></tr>" for k, v in rows)
    support = (billing.get(db).get("support") or {}).get("phone") or ""
    helpline = (
        f'<p class="foot">{e(t["help"])}: <span dir="ltr">{e(support)}</span></p>'
        if support and "000 0000000" not in support
        else ""
    )
    side = "right" if ur else "left"
    font = "'Noto Nastaliq Urdu',serif" if ur else "system-ui,sans-serif"
    if fmt == "thermal":
        style = (
            "@page{size:80mm auto;margin:3mm}"
            f"body{{font-family:{font};width:72mm;margin:0 auto;font-size:12px}}"
            "h1{font-size:15px;margin:0;text-align:center}"
            ".by{text-align:center;margin:0 0 4px}"
            ".no{font-size:17px;font-weight:800;text-align:center;margin:4px 0;"
            "border-top:1px dashed #000;border-bottom:1px dashed #000;padding:4px 0}"
            "table{width:100%;border-collapse:collapse}"
            f"th,td{{text-align:{side};padding:3px 0;vertical-align:top}}"
            "th{width:44%}td{font-family:system-ui,sans-serif;direction:ltr}"
            ".ok{margin-top:6px;border-top:1px dashed #000;padding-top:6px;text-align:center}"
            ".foot{text-align:center;margin:4px 0 0}small{font-size:10px}"
            "@media print{button{display:none}}" + THERMAL_INK
        )
    else:
        style = (
            "@page{size:A4;margin:16mm}"
            f"body{{font-family:{font};max-width:640px;margin:32px auto;padding:0 20px;color:#0f172a}}"
            "h1{font-size:24px;margin:0}.by{margin:2px 0 14px;color:#475569}"
            ".no{font-size:28px;font-weight:800;margin:0 0 16px}"
            "table{width:100%;border-collapse:collapse}"
            f"th,td{{text-align:{side};padding:9px 6px;border-bottom:1px solid #e2e8f0}}"
            "th{font-weight:600;color:#475569;width:42%}"
            "td{font-family:system-ui,sans-serif;direction:ltr}"
            ".ok{margin-top:18px;padding:12px 14px;border-radius:12px;background:#ecfdf5;"
            "color:#065f46;font-weight:600}.foot{margin-top:10px;color:#475569}"
            "@media print{button{display:none}}"
        )
    lang, direction = ("ur", "rtl") if ur else ("en", "ltr")
    return (
        f'<!doctype html><html lang="{lang}" dir="{direction}"><head><meta charset="utf-8">'
        f"<title>{e(p.receipt_no or t['title'])}</title><style>{style}</style></head><body>"
        f'<h1>{e(t["title"])}</h1><p class="by">{e(t["from"])}</p>'
        f'<p class="no">{e(p.receipt_no or "")}</p><table>{body}</table>'
        f'<p class="ok">{e(t["thanks"])}</p>{helpline}'
        f'<button onclick="print()">{e(t["print"])}</button></body></html>'
    )
