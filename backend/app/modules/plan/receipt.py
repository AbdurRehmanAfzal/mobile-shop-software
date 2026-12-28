"""The page of a software-fee payment, to print: A4 or an 80 mm slip, in English, Urdu or Roman.

One page for both readers (owner 2026-12-02): the shop prints it from Software fees, the provider
from the control room. Owner 2026-12-28 (ADR-205): a modern bill with the provider's logo and
contact lines (`billing.brand`, ADR-199), the shop it is for, what the package costs at its list
price, what the shop saved and what it paid, the days it covers and when the next fee is due — and
a stamp: PAID for an approved payment, UNPAID for one still waiting to be checked, CANCELLED for one
taken back. Every figure is the payment's own (`fees.summary`: its order, the server's quote of that
day); nothing is priced here. The 80 mm slip ends its style with `THERMAL_INK` (ADR-135)."""

import html

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.admin import fees
from app.modules.admin.fees import FeePayment
from app.modules.auth.models import Organisation, Shop
from app.modules.auth.profile import THERMAL_INK
from app.modules.plan import billing
from app.modules.plan import renewal_invoice as ri

LANGS = ("en", "ur", "roman")

T = {
    "en": {
        "title": "Renewal receipt",
        "title_wait": "Fee invoice",
        "product": "Mobile Shop software",
        "no": "Receipt no.",
        "date": "Date",
        "to": "Billed to",
        "shop": "Shop",
        "owner": "Owner",
        "phone": "Phone",
        "pay": "Payment",
        "method": "Paid through",
        "ref": "Reference",
        "paid_on": "Paid on",
        "what": "Description",
        "period": "Period",
        "amount": "Amount",
        "line": "{plan} package",
        "module": "Module: {x}",
        "addon": "Service: {x}",
        "month1": "1 month",
        "months": "{n} months",
        "list": "Price of the package",
        "saved": "Your discount",
        "years": "incl. {n}% for paying for years",
        "dues": "Against fee still unpaid",
        "total": "Package total",
        "paid": "Amount received",
        "due": "Amount to pay",
        "valid": "Your software is valid",
        "span": "{a} to {b}",
        "next": "Next payment due",
        "upgrade": "You can upgrade your package any time from More → Software fees.",
        "stamp_paid": "PAID",
        "stamp_wait": "UNPAID",
        "stamp_void": "CANCELLED",
        "wait": "This payment is waiting to be checked. The package changes once it is approved.",
        "void": "This payment was taken back: {why}",
        "replaces": "Corrects receipt {no}",
        "thanks": "Thank you! Your payment is received.",
        "help": "Help",
        "print": "Print",
    },
    "ur": {
        "title": "تجدید کی رسید",
        "title_wait": "فیس کا بل",
        "product": "موبائل شاپ سافٹ ویئر",
        "no": "رسید نمبر",
        "date": "تاریخ",
        "to": "بل برائے",
        "shop": "دکان",
        "owner": "مالک",
        "phone": "فون",
        "pay": "ادائیگی",
        "method": "ذریعہ",
        "ref": "حوالہ",
        "paid_on": "ادائیگی کی تاریخ",
        "what": "تفصیل",
        "period": "مدت",
        "amount": "رقم",
        "line": "{plan} پیکج",
        "module": "ماڈیول: {x}",
        "addon": "سروس: {x}",
        "month1": "1 مہینہ",
        "months": "{n} مہینے",
        "list": "پیکج کی قیمت",
        "saved": "آپ کی رعایت",
        "years": "سالوں کی ادائیگی پر {n} رعایت سمیت",
        "dues": "پچھلی باقی فیس میں",
        "total": "پیکج کی کل رقم",
        "paid": "وصول شدہ رقم",
        "due": "ادا کرنی ہے",
        "valid": "آپ کا سافٹ ویئر چلے گا",
        "span": "{a} سے {b} تک",
        "next": "اگلی ادائیگی",
        "upgrade": "آپ کسی بھی وقت مزید ← سافٹ ویئر فیس سے اپنا پیکج بڑھا سکتے ہیں۔",
        "stamp_paid": "ادا شدہ",
        "stamp_wait": "ادا نہیں ہوئی",
        "stamp_void": "منسوخ",
        "wait": "یہ ادائیگی جانچ کے انتظار میں ہے۔ منظوری کے بعد پیکج بدلے گا۔",
        "void": "یہ ادائیگی واپس لی گئی: {why}",
        "replaces": "رسید {no} کی درستی",
        "thanks": "شکریہ! آپ کی ادائیگی وصول ہو گئی۔",
        "help": "مدد",
        "print": "پرنٹ",
    },
    "roman": {
        "title": "Renewal receipt",
        "title_wait": "Fee ka bill",
        "product": "Mobile Shop software",
        "no": "Raseed number",
        "date": "Tareekh",
        "to": "Bill kis ke liye",
        "shop": "Dukaan",
        "owner": "Maalik",
        "phone": "Phone",
        "pay": "Payment",
        "method": "Kis zariye se",
        "ref": "Reference",
        "paid_on": "Payment ki tareekh",
        "what": "Tafseel",
        "period": "Muddat",
        "amount": "Raqam",
        "line": "{plan} package",
        "module": "Module: {x}",
        "addon": "Service: {x}",
        "month1": "1 mahina",
        "months": "{n} mahine",
        "list": "Package ki qeemat",
        "saved": "Aap ka discount",
        "years": "saal ki payment par {n}% discount samait",
        "dues": "Pichhli baqi fee mein",
        "total": "Package ki kul raqam",
        "paid": "Wasool shuda raqam",
        "due": "Ada karni hai",
        "valid": "Aap ka software chalega",
        "span": "{a} se {b} tak",
        "next": "Agli payment",
        "upgrade": "Aap kisi bhi waqt More → Software fees se apna package barha sakte hain.",
        "stamp_paid": "PAID",
        "stamp_wait": "UNPAID",
        "stamp_void": "CANCELLED",
        "wait": "Yeh payment check hone ke intezar mein hai. Approve hone ke baad package badlega.",
        "void": "Yeh payment wapas li gayi: {why}",
        "replaces": "Raseed {no} ki durusti",
        "thanks": "Shukriya! Aap ki payment mil gayi.",
        "help": "Madad",
        "print": "Print",
    },
}


def shop_of(db: Session, p: FeePayment) -> Shop | None:
    """the shop the payment was made for (the organisation's first shop when none is on the row)"""
    shop = db.get(Shop, p.shop_id) if getattr(p, "shop_id", None) else None
    return shop or db.scalar(
        select(Shop).where(Shop.organisation_id == p.organisation_id).order_by(Shop.created_at)
    )


def _rs(v) -> str:
    return f"Rs. {round(float(v or 0)):,}"


def _day(d) -> str:
    return d.strftime("%d-%m-%Y") if d else "-"


def page(
    db: Session,
    p: FeePayment,
    lang: str | None = None,
    fmt: str = "a4",
    *,
    ur: bool = False,
) -> str:
    e = html.escape
    shop = shop_of(db, p)
    # English unless another language is asked (as the page always was; the app asks the user's)
    lg = lang if lang in LANGS else ("ur" if ur else "en")
    t = T[lg]
    org = db.get(Organisation, p.organisation_id)
    s = fees.summary(db, p)
    brand = billing.brand(db)
    thermal = fmt == "thermal"
    n = lambda v: f'<span class="n">{e(str(v))}</span>'
    owner = ri.owner_of(db, shop) if shop else None
    state = "paid" if p.status == fees.APPROVED else "wait" if p.status == fees.PENDING else "void"
    title = t["title"] if state == "paid" else t["title_wait"]
    paid_on = p.paid_on or (p.handled_at or p.created_at).date()
    months = lambda k: t["month1"] if k == 1 else t["months"].format(n=k)

    who = [
        (t["shop"], e(shop.name if shop else "-")),
        (t["owner"], e(owner.name if owner and owner.name else "-")),
        (t["phone"], n((owner.phone if owner else None) or (shop.phone if shop else None) or "-")),
    ]
    pay = [
        (t["method"], e(p.method)),
        (t["ref"], n(p.reference or "-")),
        (t["paid_on"], n(_day(paid_on))),
    ]
    info = lambda rows: "".join(f"<tr><th>{e(k)}</th><td>{v}</td></tr>" for k, v in rows)

    span = (
        n(t["span"].format(a=_day(s["from"]), b=_day(s["to"])))
        if s["from"] and s["to"]
        else n(_day(s["to"]))
    )
    o = p.package_order if isinstance(p.package_order, dict) else None
    rows = ""
    if o:
        for x in o.get("lines", []):
            if x.get("kind") == "package":
                name = t["line"].format(plan=str(x.get("key", "")).capitalize())
            elif x.get("kind") == "module":
                name = t["module"].format(x=(x.get("ur") if lg == "ur" else None) or x.get("en"))
            else:
                word = x.get("ur") if lg == "ur" else x.get("roman") if lg == "roman" else None
                name = t["addon"].format(x=word or x.get("en"))
            rows += (
                f"<tr><td>{e(name)}</td><td>{e(months(p.months or o.get('months') or 1))}</td>"
                f"<td class='a'>{n(_rs(x.get('amount')))}</td></tr>"
            )
    elif p.months:
        rows += (
            f"<tr><td>{e(t['line'].format(plan=str(s['plan']).capitalize()))}</td>"
            f"<td>{e(months(p.months))}</td><td class='a'>{n(_rs(s['total']))}</td></tr>"
        )
    if s["to_dues"]:
        rows += (
            f"<tr><td>{e(t['dues'])}</td><td></td><td class='a'>{n(_rs(s['to_dues']))}</td></tr>"
        )

    sums = []
    if s["saved"]:
        sums.append((t["list"], _rs(s["actual"]), ""))
        sub = t["years"].format(n=s["discount_pct"]) if s["discount_pct"] else ""
        sums.append((t["saved"], "- " + _rs(s["saved"]), sub))
    if s["months"] or o:
        sums.append((t["total"], _rs(s["total"]), ""))
    if s["to_dues"]:
        sums.append((t["dues"], _rs(s["to_dues"]), ""))
    sums_html = "".join(
        f"<div class='sum'><span>{e(k)}{f'<small>{e(sub)}</small>' if sub else ''}</span>"
        f"<b>{n(v)}</b></div>"
        for k, v, sub in sums
    )
    # a payment taken back is owed by no one: its amount stands plain, never "to pay"
    big = t["paid"] if state == "paid" else t["amount"] if state == "void" else t["due"]
    total = f"<div class='total'><span>{e(big)}</span><b>{n(_rs(p.amount))}</b></div>"

    notes = ""
    if state == "wait":
        notes += f"<p class='note'>{e(t['wait'])}</p>"
    if state == "void":
        notes += f"<p class='note'>{e(t['void'].format(why=p.void_reason or '-'))}</p>"
    if p.replaces_id:
        old = db.get(FeePayment, p.replaces_id)
        if old and old.receipt_no:
            notes += f"<p class='muted'>{e(t['replaces'].format(no=old.receipt_no))}</p>"
    valid = ""
    if s["to"] and state != "void":
        valid = (
            f"<div class='valid'><div><span>{e(t['valid'])}</span><b>{span}</b></div>"
            f"<div><span>{e(t['next'])}</span><b>{n(_day(s['next']))}</b></div></div>"
        )
    up = f"<p class='up'>{e(t['upgrade'])}</p>" if state == "paid" and org else ""
    stamp = f'<span class="stamp {state}">{e(t["stamp_" + state])}</span>'
    contact_html = "".join(f"<span>{n(x)}</span>" for x in ri.contact_lines(brand))
    support = (billing.get(db).get("support") or {}).get("phone") or ""
    helpline = (
        f'<p class="muted">{e(t["help"])}: {n(support)}</p>'
        if support and "000 0000000" not in support and not contact_html
        else ""
    )

    side, other = ("right", "left") if lg == "ur" else ("left", "right")
    font = "'Noto Nastaliq Urdu',serif" if lg == "ur" else "'Inter','Segoe UI',system-ui,sans-serif"
    common = (
        ".n{font-family:'Inter','Segoe UI',system-ui,sans-serif;direction:ltr;unicode-bidi:isolate}"
        ".brand{display:inline-flex;align-items:center;gap:10px}.bname{font-weight:800}"
        "table{width:100%;border-collapse:collapse}small{display:block;font-size:11px}"
        "@media print{button{display:none}}"
    )
    if thermal:
        style = (
            "@page{size:80mm auto;margin:3mm}"
            f"body{{font-family:{font};width:72mm;margin:0 auto;font-size:12px}}"
            + common
            + ".top{text-align:center}.brand{flex-direction:column;gap:3px}.mark{width:34px;height:34px}"
            ".logo{max-height:42px;max-width:60%}.bname{font-size:16px}.sub{margin:0}"
            "h1{font-size:15px;margin:5px 0 0;padding:4px 0;border-top:2px solid #000;"
            "border-bottom:2px solid #000;text-align:center}"
            ".meta{display:flex;justify-content:space-between;margin:4px 0}"
            ".stamp{display:block;text-align:center;margin:4px auto;padding:3px 0;border:2px solid #000;"
            "border-radius:5px;font-size:16px;font-weight:900;letter-spacing:2px}"
            "h2{font-size:12px;margin:7px 0 2px;border-bottom:1px solid #000}"
            f"th,td{{text-align:{side};padding:2px 0;vertical-align:top}}.info th{{width:36%}}"
            f".a{{text-align:{other}}}.list{{margin-top:6px;border-top:1px solid #000}}"
            ".list thead th{border-bottom:1px solid #000}"
            ".sum{display:flex;justify-content:space-between;padding:2px 0}"
            ".total{display:flex;justify-content:space-between;align-items:center;margin-top:5px;"
            "border:2px solid #000;border-radius:5px;padding:5px 6px;font-size:15px}"
            ".valid{margin-top:6px;border:1px solid #000;border-radius:5px;padding:4px 6px}"
            ".valid div{display:flex;justify-content:space-between;gap:6px}"
            ".note{margin:5px 0 0;border:1px solid #000;border-radius:4px;padding:3px 5px}"
            ".muted,.up{margin:4px 0 0;font-size:10.5px}"
            ".contact{margin-top:7px;border-top:1px dashed #000;padding-top:5px;text-align:center}"
            ".contact span{display:block}.thanks{text-align:center;margin:5px 0 0}"
            ".cols{display:block}" + THERMAL_INK
        )
    else:
        tone = {"paid": "#047857", "wait": "#b45309", "void": "#b91c1c"}[state]
        box = {"paid": "#047857", "wait": "#b91c1c", "void": "#64748b"}[state]
        style = (
            "@page{size:A4;margin:14mm}"
            f"body{{font-family:{font};max-width:760px;margin:26px auto;padding:0 20px;color:#0f172a;"
            "font-size:14px;line-height:1.45;position:relative}"
            + common
            + ".top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;"
            "padding-bottom:16px;border-bottom:3px solid #065f46}"
            ".logo{max-height:60px;max-width:240px}.bname{font-size:24px}"
            ".sub{margin:4px 0 0;color:#475569}"
            f".doc{{text-align:{other}}}h1{{font-size:26px;margin:0;color:#065f46}}"
            ".meta{margin-top:6px;color:#475569;display:flex;flex-direction:column;gap:2px}"
            ".meta b{color:#0f172a}"
            ".sumrow{display:flex;align-items:center;gap:16px;margin-top:12px}"
            ".sumrow .sums{margin-top:0}.stampcell{flex:1;display:flex;justify-content:center}"
            ".stamp{display:inline-block;transform:rotate(-12deg);"
            f"border:4px solid {tone};color:{tone};border-radius:14px;padding:6px 18px;"
            "font-size:30px;font-weight:900;letter-spacing:4px;opacity:.85;background:#fff}"
            ".cols{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:18px}"
            ".box{border:1px solid #e2e8f0;border-radius:14px;padding:12px 14px;background:#f8fafc}"
            "h2{font-size:12px;margin:0 0 6px;color:#065f46;text-transform:uppercase;letter-spacing:.8px}"
            f"th,td{{text-align:{side};padding:4px 0;vertical-align:top}}"
            ".info th{font-weight:500;color:#64748b;width:40%}.info td{font-weight:600}"
            ".list{margin-top:18px}.list thead th{background:#0f172a;color:#fff;font-weight:600;"
            "font-size:12.5px;padding:9px 12px}.list td{padding:11px 12px;border-bottom:1px solid #e2e8f0}"
            f".a{{text-align:{other} !important}}"
            ".sums{width:58%;margin-top:12px}"
            ".sum{display:flex;justify-content:space-between;gap:10px;padding:6px 4px;"
            "border-bottom:1px dashed #e2e8f0}.sum small{color:#047857;font-weight:600}"
            f".total{{display:flex;justify-content:space-between;align-items:center;margin-top:10px;"
            f"padding:13px 16px;border-radius:14px;background:{box};color:#fff;font-size:15px}}"
            ".total b{font-size:22px}"
            ".valid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:18px}"
            ".valid div{border-radius:14px;background:#ecfdf5;color:#065f46;padding:12px 14px;"
            "display:flex;flex-direction:column;gap:2px}.valid b{font-size:16px}"
            ".note{margin:14px 0 0;padding:10px 14px;border-radius:12px;background:#fef3c7;"
            "color:#92400e;font-weight:700}"
            ".up{margin:14px 0 0;color:#065f46;font-weight:600}.muted{color:#64748b;margin:8px 0 0}"
            ".contact{margin-top:22px;padding-top:12px;border-top:1px solid #e2e8f0;display:flex;"
            "flex-wrap:wrap;gap:6px 18px;color:#475569;font-size:12.5px}"
            ".thanks{margin:10px 0 0;color:#065f46;font-weight:700}"
            "*{-webkit-print-color-adjust:exact;print-color-adjust:exact}"
        )
    lang_attr, direction = ("ur", "rtl") if lg == "ur" else ("en", "ltr")
    head = (
        f'<div class="top"><div>{ri.logo_html(brand, thermal=thermal)}'
        f'<p class="sub">{e(t["product"])}</p></div>'
        f'<div class="doc"><h1>{e(title)}</h1><div class="meta">'
        f"<span>{e(t['no'])} <b>{n(p.receipt_no or '-')}</b></span>"
        f"<span>{e(t['date'])} <b>{n(_day(paid_on))}</b></span></div></div></div>"
    )
    thanks = f'<p class="thanks">{e(t["thanks"])}</p>' if state == "paid" else ""
    sums_box = f'<div class="sums">{sums_html}{total}</div>'
    sumblock = (
        sums_box
        if thermal
        else f'<div class="sumrow"><div class="stampcell">{stamp}</div>{sums_box}</div>'
    )
    return (
        f'<!doctype html><html lang="{lang_attr}" dir="{direction}"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>{e(p.receipt_no or title)}</title><style>{style}</style></head><body>{head}{stamp if thermal else ''}"
        f'<div class="cols"><div class="box"><h2>{e(t["to"])}</h2><table class="info">{info(who)}</table></div>'
        f'<div class="box"><h2>{e(t["pay"])}</h2><table class="info">{info(pay)}</table></div></div>'
        f'<table class="list"><thead><tr><th>{e(t["what"])}</th><th>{e(t["period"])}</th>'
        f'<th class="a">{e(t["amount"])}</th></tr></thead><tbody>{rows}</tbody></table>'
        f"{sumblock}{valid}{notes}{up}{thanks}{helpline}"
        f'<div class="contact">{contact_html}</div>'
        f'<button onclick="print()">{e(t["print"])}</button></body></html>'
    )
