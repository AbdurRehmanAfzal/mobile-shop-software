"""The renewal invoice (owner 2026-12-20, ADR-197): what a shop pays to keep its package, as a
page the provider prints or sends when the package is about to end — A4 or an 80 mm slip — and the
WhatsApp message that goes with it.

It is derived and stores nothing: the shop and its owner, the package and the days it has left
(`plans.days_left`), the fee from the same quote the fees page uses (`order.quote`, so an agreed
fee, a special price and a running sale are all in it), fee still unpaid (`fees.dues_left`) and
where to pay (`billing.for_shopkeeper`). The provider's name, logo and contact lines stand at the
top and the foot (`billing.brand`). The 80 mm slip ends its style with `THERMAL_INK`."""

import datetime as dt
import html
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import today as shop_today
from app.core.errors import NotFound
from app.core.permissions import Role
from app.core.pk import wa_number
from app.modules.admin import fees, plans
from app.modules.admin import modules as mods
from app.modules.auth.models import Shop, User
from app.modules.auth.profile import THERMAL_INK, money
from app.modules.plan import billing, latefee, order
from app.modules.public import pricing

LANGS = ("en", "ur", "roman")

T = {
    "en": {
        "title": "Renewal invoice",
        "product": "Mobile Shop software",
        "no": "Invoice no.",
        "date": "Date",
        "to": "Billed to",
        "shop": "Shop",
        "address": "Address",
        "owner": "Owner",
        "phone": "Mobile",
        "pack": "Package",
        "plan": "Package",
        "until": "Valid until",
        "left": "Days left",
        "in_days": "{n} days left",
        "today": "Ends today",
        "over": "Ended {n} days ago",
        "what": "Description",
        "period": "Period",
        "amount": "Amount",
        "line": "{plan} package",
        "months": "{n} months",
        "month1": "1 month",
        "module": "Extra: {x}",
        "discount": "Discount ({n}%)",
        "dues": "Earlier fee still unpaid",
        "late": "Late fee (not paid within the {n} grace days)",
        "late_soon": "Please pay by {d}. After that a late fee of {x} is added.",
        "cloud": "This software runs on cloud servers that we pay for every month, so the fee is due on time.",
        "link": "Pay and send the proof here",
        "m_late": "Late fee: {x}",
        "total": "Total to pay",
        "choose": "Choose a package to continue",
        "per": "per month",
        "pay": "Pay into",
        "after": "After paying, send the transaction ID in More → Software fees → I have paid.",
        "contact": "Contact",
        "thanks": "Thank you for working with us.",
        "print": "Print",
        "hello": "Assalam o alaikum {x},",
        "m_in": "The {plan} package of {shop} ends in {n} days ({d}).",
        "m_today": "The {plan} package of {shop} ends today ({d}).",
        "m_over": "The {plan} package of {shop} ended {n} days ago ({d}).",
        "m_fee": "Renewal fee ({m}): {x}",
        "m_dues": "Earlier fee still unpaid: {x}",
        "m_total": "Total to pay: {x}",
        "m_packs": "Packages (per month):",
    },
    "ur": {
        "title": "تجدید کا بل",
        "product": "موبائل شاپ سافٹ ویئر",
        "no": "بل نمبر",
        "date": "تاریخ",
        "to": "بل کس کے نام",
        "shop": "دکان",
        "address": "پتہ",
        "owner": "مالک",
        "phone": "موبائل",
        "pack": "پیکج",
        "plan": "پیکج",
        "until": "کب تک",
        "left": "باقی دن",
        "in_days": "{n} دن باقی",
        "today": "آج ختم",
        "over": "{n} دن پہلے ختم",
        "what": "تفصیل",
        "period": "مدت",
        "amount": "رقم",
        "line": "{plan} پیکج",
        "months": "{n} مہینے",
        "month1": "1 مہینہ",
        "module": "اضافی: {x}",
        "discount": "رعایت ({n}%)",
        "dues": "پچھلی باقی فیس",
        "late": "تاخیر کی فیس ({n} دن کی مہلت میں ادا نہیں ہوئی)",
        "late_soon": "براہ کرم {d} تک ادا کر دیں۔ اس کے بعد {x} تاخیر کی فیس لگے گی۔",
        "cloud": "یہ سافٹ ویئر کلاؤڈ سرورز پر چلتا ہے جن کا خرچ ہم ہر مہینے دیتے ہیں، اس لیے فیس وقت پر ضروری ہے۔",
        "link": "یہاں ادا کریں اور ثبوت بھیجیں",
        "m_late": "تاخیر کی فیس: {x}",
        "total": "کل ادا کرنی ہے",
        "choose": "جاری رکھنے کے لیے پیکج چنیں",
        "per": "ماہانہ",
        "pay": "یہاں ادا کریں",
        "after": "ادائیگی کے بعد مزید ← سافٹ ویئر فیس ← میں نے ادا کر دیا میں ٹرانزیکشن آئی ڈی بھیجیں۔",
        "contact": "رابطہ",
        "thanks": "ہمارے ساتھ کام کرنے کا شکریہ۔",
        "print": "پرنٹ",
        "hello": "السلام علیکم {x}،",
        "m_in": "{shop} کا {plan} پیکج {n} دن میں ختم ہو رہا ہے ({d})۔",
        "m_today": "{shop} کا {plan} پیکج آج ختم ہو رہا ہے ({d})۔",
        "m_over": "{shop} کا {plan} پیکج {n} دن پہلے ختم ہو چکا ہے ({d})۔",
        "m_fee": "تجدید کی فیس ({m}): {x}",
        "m_dues": "پچھلی باقی فیس: {x}",
        "m_total": "کل ادا کرنی ہے: {x}",
        "m_packs": "پیکج (ماہانہ):",
    },
    "roman": {
        "title": "Renewal ka bill",
        "product": "Mobile Shop software",
        "no": "Bill number",
        "date": "Tareekh",
        "to": "Bill kis ke naam",
        "shop": "Dukaan",
        "address": "Pata",
        "owner": "Malik",
        "phone": "Mobile",
        "pack": "Package",
        "plan": "Package",
        "until": "Kab tak",
        "left": "Baqi din",
        "in_days": "{n} din baqi",
        "today": "Aaj khatam",
        "over": "{n} din pehle khatam",
        "what": "Tafseel",
        "period": "Muddat",
        "amount": "Raqam",
        "line": "{plan} package",
        "months": "{n} mahine",
        "month1": "1 mahina",
        "module": "Izafi: {x}",
        "discount": "Riayat ({n}%)",
        "dues": "Pichli baqi fee",
        "late": "Late fee ({n} din ki mohlat mein ada nahi hui)",
        "late_soon": "Meherbani kar ke {d} tak ada kar dein. Us ke baad {x} late fee lagegi.",
        "cloud": "Yeh software cloud servers par chalta hai jin ka kharcha hum har mahine dete hain, is liye fee waqt par zaroori hai.",
        "link": "Yahan ada karein aur saboot bhejein",
        "m_late": "Late fee: {x}",
        "total": "Kul ada karni hai",
        "choose": "Jari rakhne ke liye package chunein",
        "per": "mahana",
        "pay": "Yahan ada karein",
        "after": "Ada karne ke baad More → Software fees → I have paid mein transaction ID bhejein.",
        "contact": "Rabta",
        "thanks": "Hamare sath kaam karne ka shukriya.",
        "print": "Print",
        "hello": "Assalam o alaikum {x},",
        "m_in": "{shop} ka {plan} package {n} din mein khatam ho raha hai ({d}).",
        "m_today": "{shop} ka {plan} package aaj khatam ho raha hai ({d}).",
        "m_over": "{shop} ka {plan} package {n} din pehle khatam ho chuka hai ({d}).",
        "m_fee": "Renewal ki fee ({m}): {x}",
        "m_dues": "Pichli baqi fee: {x}",
        "m_total": "Kul ada karni hai: {x}",
        "m_packs": "Packages (mahana):",
    },
}


def _d(v) -> str:
    return v.strftime("%d-%m-%Y") if v else "-"


def lang_of(shop: Shop, lang: str | None) -> str:
    """the asked language, else the shop's own (a printed page follows the shop)"""
    want = lang or shop.default_locale or "en"
    return want if want in LANGS else "en"


def owner_of(db: Session, shop: Shop) -> User | None:
    return db.scalar(
        select(User)
        .where(User.organisation_id == shop.organisation_id, User.role == Role.OWNER)
        .order_by(User.created_at)
    )


def facts(db: Session, shop: Shop, months: int = 1) -> dict:
    """Everything the page and the message say. A shop on a paid package is quoted that package;
    a shop on a trial has not chosen one, so it gets every package's price for it."""
    org = shop.organisation
    if org.plan_expires_at is None:
        raise NotFound(
            code="no_renewal",
            message_en="This shop's package has no end date, so there is nothing to renew.",
            message_ur="اس دکان کے پیکج کی کوئی آخری تاریخ نہیں، اس لیے تجدید کی ضرورت نہیں۔",
        )
    owner = owner_of(db, shop)
    lines: list[dict] = []
    offers: list[dict] = []
    discount, pct, total = Decimal(0), 0, None
    if org.plan in pricing.PAID:
        q = order.quote(
            db,
            org,
            plan=org.plan,
            modules=mods.effective(org),
            addons=[],
            months=months,
            any_months=True,
        )
        lines = [
            {
                "kind": x["kind"],
                "key": x["key"],
                "en": x.get("en"),
                "ur": x.get("ur"),
                "amount": x["amount"],
            }
            for x in q["lines"]
        ]
        discount, pct, total = q["discount"], q["discount_pct"], q["total"]
    else:
        for plan in pricing.PAID:
            q = order.quote(db, org, plan=plan, modules=[], addons=[], months=1)
            offers.append({"plan": plan, "amount": q["total"]})
    # fee still unpaid, the late fee of it (ADR-200) on a line of its own
    rows = fees.dues(db, org.id, for_provider=False)["rows"]
    late = sum((r["left"] for r in rows if r["kind"] == "late"), Decimal(0))
    dues = sum((r["left"] for r in rows if r["kind"] != "late"), Decimal(0))
    if total is not None:
        total += dues + late
    sched = billing.schedule(db)
    late_on = latefee.charged_on(org, sched)
    brand = billing.brand(db)
    from app.modules.admin import logincard

    exp = org.plan_expires_at
    return {
        "no": f"RN-{exp:%y%m%d}-{shop.id.hex[:4].upper()}",
        "date": shop_today(),
        "shop": shop.name,
        "address": ", ".join(x.strip() for x in (shop.address, shop.city) if x and x.strip()),
        "owner": owner.name if owner else "",
        "phone": (owner.phone if owner else "") or shop.phone or "",
        "plan": org.plan,
        "until": exp,
        "days_left": plans.days_left(org),
        "months": months,
        "lines": lines,
        "offers": offers,
        "discount": discount,
        "discount_pct": pct,
        "dues": dues,
        "late": late,
        "grace_days": plans.grace_for(org, sched),
        # not charged yet: the last day to pay without it, and what it would be
        "late_soon": (
            {"by": late_on - dt.timedelta(days=1), "amount": latefee.amount(sched)}
            if late_on is not None and not late and latefee.charged(db, org) is None
            else None
        ),
        "fees_url": logincard.site_of(None, brand) + "/more/fees",
        "total": total,
    }


def _pay_lines(db: Session) -> list[str]:
    b = billing.for_shopkeeper(db)
    out = []
    if b["bank"]:
        bk = b["bank"]
        keys = ("bank_name", "account_title", "account_number", "iban")
        out.append(" · ".join(str(bk[k]) for k in keys if bk.get(k)))
    for w in b["wallets"]:
        out.append(" · ".join(str(w[k]) for k in ("label", "account_name", "number") if w.get(k)))
    return [x for x in out if x]


def _left_words(t: dict, left: int | None) -> str:
    if left is None:
        return "-"
    if left > 0:
        return t["in_days"].format(n=left)
    return t["today"] if left == 0 else t["over"].format(n=-left)


def _months(t: dict, n: int) -> str:
    return t["month1"] if n == 1 else t["months"].format(n=n)


def _plan(key: str) -> str:
    return key.capitalize()


def contact_lines(brand: dict) -> list[str]:
    """the person (when the profile names one), the numbers, the email, the address, the websites"""
    p = brand.get("person") or {}
    who = " · ".join(x for x in (p.get("name"), p.get("title")) if x)
    wa = brand.get("whatsapp")
    lines = [
        who,
        p.get("phone"),
        brand.get("phone"),
        f"WhatsApp {wa}" if wa and wa != brand.get("phone") else "",
        brand.get("email"),
        p.get("email") if p.get("email") != brand.get("email") else "",
        brand.get("address"),
        *brand.get("sites", []),
    ]
    return [str(x) for x in lines if x]


def logo_html(brand: dict, *, thermal: bool) -> str:
    """the provider's logo: the one uploaded in its profile, else a drawn mark, with the name. On an 80 mm slip the drawn mark is an outline (a thermal head prints no filled band)."""
    e = html.escape
    if brand.get("logo"):
        return (
            f'<span class="brand"><img class="logo" src="{brand["logo"]}" alt="">'
            f'<span class="bname">{e(brand["name"])}</span></span>'
        )
    box = (
        '<rect x="1.5" y="1.5" width="45" height="45" rx="11" fill="none" stroke="#000" stroke-width="3"/>'
        if thermal
        else '<rect width="48" height="48" rx="12" fill="#065f46"/>'
    )
    ink = "#000" if thermal else "#fff"
    mark = (
        f'<svg class="mark" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">{box}'
        f'<circle cx="14" cy="24" r="6" fill="none" stroke="{ink}" stroke-width="3.2"/>'
        f'<circle cx="29" cy="24" r="6" fill="none" stroke="{ink}" stroke-width="3.2"/>'
        f'<path d="M38.5 16v16" stroke="{ink}" stroke-width="3.2" stroke-linecap="round"/></svg>'
    )
    return f'<span class="brand">{mark}<span class="bname">{e(brand["name"])}</span></span>'


def page(
    db: Session, shop: Shop, *, lang: str | None = None, fmt: str = "a4", months: int = 1
) -> str:
    e = html.escape
    lg = lang_of(shop, lang)
    t = T[lg]
    f = facts(db, shop, months)
    brand = billing.brand(db)
    thermal = fmt == "thermal"
    m = lambda v: money(shop, v)
    n = lambda v: f'<span class="n">{e(str(v))}</span>'

    who = [
        (t["shop"], f["shop"]),
        (t["address"], f["address"]),
        (t["owner"], f["owner"]),
        (t["phone"], f["phone"]),
    ]
    who_html = "".join(
        f"<tr><th>{e(k)}</th><td>{n(v) if k == t['phone'] else e(v or '-')}</td></tr>"
        for k, v in who
    )
    pack = [
        (t["plan"], e(_plan(f["plan"]))),
        (t["until"], n(_d(f["until"]))),
        (t["left"], f'<span class="chip">{e(_left_words(t, f["days_left"]))}</span>'),
    ]
    pack_html = "".join(f"<tr><th>{e(k)}</th><td>{v}</td></tr>" for k, v in pack)

    period = _months(t, f["months"])
    rows = ""
    for x in f["lines"]:
        if x["kind"] == "package":
            name = t["line"].format(plan=_plan(x["key"]))
        else:
            name = t["module"].format(
                x=(x.get("ur") if lg == "ur" else None) or x.get("en") or x["key"]
            )
        rows += (
            f"<tr><td>{e(name)}</td><td>{e(period)}</td><td class='a'>{n(m(x['amount']))}</td></tr>"
        )
    for x in f["offers"]:
        rows += (
            f"<tr><td>{e(t['line'].format(plan=_plan(x['plan'])))}</td><td>{e(t['per'])}</td>"
            f"<td class='a'>{n(m(x['amount']))}</td></tr>"
        )
    if f["discount"]:
        rows += (
            f"<tr><td>{e(t['discount'].format(n=f['discount_pct']))}</td><td></td>"
            f"<td class='a'>{n('-' + m(f['discount']))}</td></tr>"
        )
    if f["dues"]:
        rows += f"<tr><td>{e(t['dues'])}</td><td></td><td class='a'>{n(m(f['dues']))}</td></tr>"
    if f["late"]:
        rows += (
            f"<tr><td>{e(t['late'].format(n=f['grace_days']))}</td><td></td>"
            f"<td class='a'>{n(m(f['late']))}</td></tr>"
        )
    if f["total"] is not None:
        foot = f"<div class='total'><span>{e(t['total'])}</span><b>{n(m(f['total']))}</b></div>"
    else:
        foot = f"<p class='choose'>{e(t['choose'])}</p>"

    pays = _pay_lines(db)
    soon = f["late_soon"]
    warn = (
        f"<p class='warn'>{e(t['late_soon'].format(d=_d(soon['by']), x=m(soon['amount'])))}</p>"
        if soon
        else ""
    )
    pay = (
        f"<div class='pay'><h2>{e(t['pay'])}</h2><ul>"
        + "".join(f"<li>{n(x)}</li>" for x in pays)
        + f"<li>{e(t['link'])}: {n(f['fees_url'])}</li></ul>"
        + (f"<p class='muted'>{e(t['after'])}</p>" if pays else "")
        + f"{warn}<p class='muted'>{e(t['cloud'])}</p></div>"
    )
    contact_html = "".join(f"<span>{n(x)}</span>" for x in contact_lines(brand))

    side, other = ("right", "left") if lg == "ur" else ("left", "right")
    font = "'Noto Nastaliq Urdu',serif" if lg == "ur" else "'Inter','Segoe UI',system-ui,sans-serif"
    common = (
        ".n{font-family:'Inter','Segoe UI',system-ui,sans-serif;direction:ltr;unicode-bidi:isolate}"
        ".brand{display:inline-flex;align-items:center;gap:10px}.bname{font-weight:800;letter-spacing:.2px}"
        "table{width:100%;border-collapse:collapse}ul{margin:0;padding:0;list-style:none}"
        "@media print{button{display:none}}"
    )
    if thermal:
        style = (
            "@page{size:80mm auto;margin:3mm}"
            f"body{{font-family:{font};width:72mm;margin:0 auto;font-size:12px}}"
            + common
            + ".top{text-align:center}.brand{flex-direction:column;gap:3px}.mark{width:34px;height:34px}"
            ".logo{max-height:42px;max-width:60%}.bname{font-size:16px}"
            ".sub{margin:0}h1{font-size:15px;margin:5px 0 0;padding:4px 0;border-top:2px solid #000;"
            "border-bottom:2px solid #000;text-align:center;letter-spacing:1px}"
            ".meta{display:flex;justify-content:space-between;margin:4px 0}"
            "h2{font-size:12px;margin:7px 0 2px;border-bottom:1px solid #000}"
            f"th,td{{text-align:{side};padding:2px 0;vertical-align:top}}.info th{{width:34%}}"
            f".a{{text-align:{other}}}.list{{margin-top:6px;border-top:1px solid #000}}"
            ".list thead th{border-bottom:1px solid #000}"
            ".chip{border:1px solid #000;border-radius:4px;padding:0 4px}"
            ".total{display:flex;justify-content:space-between;align-items:center;margin-top:6px;"
            "border:2px solid #000;border-radius:5px;padding:5px 6px;font-size:15px}"
            ".choose{margin:6px 0 0;border:1px solid #000;border-radius:5px;padding:4px 6px;text-align:center}"
            ".pay li{padding:1px 0;overflow-wrap:anywhere}.muted{margin:4px 0 0;font-size:10.5px}"
            ".warn{margin:5px 0 0;border:1px solid #000;border-radius:4px;padding:3px 5px}"
            ".contact{margin-top:7px;border-top:1px dashed #000;padding-top:5px;text-align:center}"
            ".contact span{display:block}.thanks{text-align:center;margin:5px 0 0}"
            ".cols{display:block}" + THERMAL_INK
        )
    else:
        style = (
            "@page{size:A4;margin:14mm}"
            f"body{{font-family:{font};max-width:760px;margin:26px auto;padding:0 20px;color:#0f172a;"
            "font-size:14px;line-height:1.45}"
            + common
            + ".top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;"
            "padding-bottom:16px;border-bottom:3px solid #065f46}"
            ".logo{max-height:60px;max-width:240px}.bname{font-size:24px;color:#0f172a}"
            ".sub{margin:4px 0 0;color:#475569}"
            f".doc{{text-align:{other}}}h1{{font-size:26px;margin:0;color:#065f46;letter-spacing:.5px}}"
            ".meta{margin-top:6px;color:#475569;display:flex;flex-direction:column;gap:2px}"
            ".meta b{color:#0f172a}"
            ".cols{display:grid;grid-template-columns:1.3fr 1fr;gap:14px;margin-top:18px}"
            ".box{border:1px solid #e2e8f0;border-radius:14px;padding:12px 14px;background:#f8fafc}"
            "h2{font-size:12px;margin:0 0 6px;color:#065f46;text-transform:uppercase;letter-spacing:.8px}"
            f"th,td{{text-align:{side};padding:4px 0;vertical-align:top}}"
            ".info th{font-weight:500;color:#64748b;width:36%}.info td{font-weight:600}"
            ".chip{display:inline-block;padding:2px 10px;border-radius:999px;background:#fef3c7;"
            "color:#92400e;font-weight:700;font-size:13px}"
            ".list{margin-top:18px}.list thead th{background:#0f172a;color:#fff;font-weight:600;"
            "font-size:12.5px;padding:9px 12px}.list td{padding:11px 12px;border-bottom:1px solid #e2e8f0}"
            f".a{{text-align:{other} !important}}"
            f".total{{display:flex;justify-content:space-between;align-items:center;margin:14px 0 0;"
            f"margin-{side}:auto;width:58%;padding:13px 16px;border-radius:14px;background:#065f46;"
            "color:#fff;font-size:15px;-webkit-print-color-adjust:exact;print-color-adjust:exact}"
            ".total b{font-size:22px}"
            ".choose{margin:14px 0 0;padding:12px 14px;border-radius:14px;background:#ecfdf5;"
            "color:#065f46;font-weight:700}"
            ".pay{margin-top:18px;border:1px dashed #94a3b8;border-radius:14px;padding:12px 14px}"
            ".pay li{padding:3px 0;font-weight:600}.muted{color:#64748b;font-size:12.5px;margin:6px 0 0}"
            ".warn{margin:8px 0 0;padding:8px 12px;border-radius:10px;background:#fef3c7;color:#92400e;"
            "font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact}"
            ".contact{margin-top:22px;padding-top:12px;border-top:1px solid #e2e8f0;display:flex;"
            "flex-wrap:wrap;gap:6px 18px;color:#475569;font-size:12.5px}"
            ".thanks{margin:10px 0 0;color:#065f46;font-weight:700}"
            ".list thead th,.chip,.box,.choose{-webkit-print-color-adjust:exact;print-color-adjust:exact}"
        )
    lang_attr, direction = ("ur", "rtl") if lg == "ur" else ("en", "ltr")
    head = (
        f'<div class="top"><div>{logo_html(brand, thermal=thermal)}'
        f'<p class="sub">{e(t["product"])}</p></div>'
        f'<div class="doc"><h1>{e(t["title"])}</h1><div class="meta">'
        f"<span>{e(t['no'])} <b>{n(f['no'])}</b></span>"
        f"<span>{e(t['date'])} <b>{n(_d(f['date']))}</b></span></div></div></div>"
    )
    return (
        f'<!doctype html><html lang="{lang_attr}" dir="{direction}"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>{e(t['title'])} · {e(f['shop'])}</title><style>{style}</style></head><body>{head}"
        f'<div class="cols"><div class="box"><h2>{e(t["to"])}</h2><table class="info">{who_html}</table></div>'
        f'<div class="box"><h2>{e(t["pack"])}</h2><table class="info">{pack_html}</table></div></div>'
        f'<table class="list"><thead><tr><th>{e(t["what"])}</th><th>{e(t["period"])}</th>'
        f'<th class="a">{e(t["amount"])}</th></tr></thead><tbody>{rows}</tbody></table>{foot}{pay}'
        f'<p class="thanks">{e(t["thanks"])}</p>'
        f'<div class="contact">{contact_html}</div>'
        f'<button onclick="print()">{e(t["print"])}</button></body></html>'
    )


def message(db: Session, shop: Shop, *, lang: str | None = None, months: int = 1) -> dict:
    """the words for WhatsApp, in the asked language, and the number they go to"""
    lg = lang_of(shop, lang)
    t = T[lg]
    f = facts(db, shop, months)
    brand = billing.brand(db)
    m = lambda v: money(shop, v)
    left = f["days_left"]
    key = "m_in" if left and left > 0 else "m_today" if left == 0 else "m_over"
    out = [f"*{brand['name']} — {t['product']}*", f"{t['title']}: {f['no']}", ""]
    if f["owner"]:
        out.append(t["hello"].format(x=f["owner"]))
    out.append(
        t[key].format(shop=f["shop"], plan=_plan(f["plan"]), n=abs(left or 0), d=_d(f["until"]))
    )
    out.append("")
    if f["total"] is not None:
        fee = f["total"] - f["dues"] - f["late"]
        out.append(t["m_fee"].format(m=_months(t, f["months"]), x=m(fee)))
        if f["dues"]:
            out.append(t["m_dues"].format(x=m(f["dues"])))
        if f["late"]:
            out.append(t["m_late"].format(x=m(f["late"])))
        if f["dues"] or f["late"]:
            out.append(t["m_total"].format(x=m(f["total"])))
    else:
        out.append(t["m_packs"])
        out += [f"• {_plan(x['plan'])}: {m(x['amount'])}" for x in f["offers"]]
    pays = _pay_lines(db)
    if pays:
        out += ["", f"{t['pay']}:"] + [f"• {x}" for x in pays] + [t["after"]]
    out += ["", f"{t['link']}:", f["fees_url"]]
    if f["late_soon"]:
        s = f["late_soon"]
        out += ["", t["late_soon"].format(d=_d(s["by"]), x=m(s["amount"]))]
    out.append(t["cloud"])
    out += ["", f"{t['contact']}:", *contact_lines(brand)]
    return {
        "text": "\n".join(out),
        "phone": wa_number(f["phone"]) if f["phone"] else None,
        "no": f["no"],
        "lang": lg,
    }
