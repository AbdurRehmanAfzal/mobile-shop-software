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
        "cur": "Current",
        "late_day": "Late fee ({n} grace days passed; {y} more every day)",
        "late_soon_day": "Please pay by {d}. After that a late fee of {x} is added, and {y} more for every day it stays unpaid.",
        "w_pending": "Warning: the fee of an earlier period is still unpaid ({x}). Please pay it together with this bill.",
        "w_pending_out": "Warning: the fee of an earlier period is still unpaid ({x}). It is not in this bill.",
        "w_paused": "The software is paused until the fee is paid.",
        "w_growing": "The late fee grows by {y} every day until the fee is paid.",
        "m_pend": "Earlier fee still unpaid ({p}): {x}",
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
        "cur": "موجودہ",
        "late_day": "تاخیر کی فیس ({n} دن کی مہلت گزر گئی؛ ہر دن {y} مزید)",
        "late_soon_day": "براہ کرم {d} تک ادا کر دیں۔ اس کے بعد {x} تاخیر کی فیس لگے گی، اور جب تک ادا نہ ہو ہر دن {y} مزید۔",
        "w_pending": "تنبیہ: پچھلی مدت کی فیس ابھی باقی ہے ({x})۔ براہ کرم اسے اس بل کے ساتھ ادا کریں۔",
        "w_pending_out": "تنبیہ: پچھلی مدت کی فیس ابھی باقی ہے ({x})۔ وہ اس بل میں شامل نہیں۔",
        "w_paused": "فیس ادا ہونے تک سافٹ ویئر رکا ہوا ہے۔",
        "w_growing": "جب تک فیس ادا نہ ہو تاخیر کی فیس ہر دن {y} بڑھتی ہے۔",
        "m_pend": "پچھلی باقی فیس ({p}): {x}",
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
        "cur": "Maujooda",
        "late_day": "Late fee ({n} din ki mohlat guzar gayi; har din {y} mazeed)",
        "late_soon_day": "Meherbani kar ke {d} tak ada kar dein. Us ke baad {x} late fee lagegi, aur jab tak ada na ho har din {y} mazeed.",
        "w_pending": "Tanbeeh: pichli muddat ki fee abhi baqi hai ({x}). Meherbani kar ke ise is bill ke sath ada karein.",
        "w_pending_out": "Tanbeeh: pichli muddat ki fee abhi baqi hai ({x}). Woh is bill mein shamil nahi.",
        "w_paused": "Fee ada hone tak software ruka hua hai.",
        "w_growing": "Jab tak fee ada na ho late fee har din {y} barhti hai.",
        "m_pend": "Pichli baqi fee ({p}): {x}",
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


PARTS = ("all", "pending", "current")


def _span(a: dt.date | None, b: dt.date | None) -> str:
    if a and b and a != b:
        return f"{_d(a)} – {_d(b)}"
    return _d(a or b) if (a or b) else ""


def facts(db: Session, shop: Shop, months: int = 1, part: str = "all") -> dict:
    """Everything the page and the message say. A shop on a paid package is quoted that package;
    a shop on a trial has not chosen one, so it gets every package's price for it.

    `part` (ADR-201): the whole bill, only the fee of earlier periods still unpaid (with the late
    fee), or only the coming period. Each earlier period is a line of its own with its dates."""
    if part not in PARTS:
        part = "all"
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
    if part == "pending":
        total = Decimal(0)
    elif org.plan in pricing.PAID:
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
    pending = [
        {
            "no": r["invoice_no"],
            "from": r["period_from"],
            "to": r["period_to"],
            "months": r["months"],
            "left": r["left"],
        }
        for r in rows
        if r["kind"] != "late" and r["left"] > 0
    ]
    if part == "pending" and not (dues or late):
        raise NotFound(
            code="no_pending",
            message_en="This shop has no earlier fee unpaid.",
            message_ur="اس دکان کی کوئی پچھلی فیس باقی نہیں۔",
        )
    dues_out = Decimal(0)  # unpaid, but left out of a bill for the coming period only
    if part == "current":
        dues_out, pending, dues, late = dues + late, [], Decimal(0), Decimal(0)
    if total is not None:
        total += dues + late
    sched = billing.schedule(db)
    late_on = latefee.charged_on(org, sched)
    day = latefee.per_day(sched)
    status = plans.status_of(org, None, plans.grace_for(org, sched))
    # the coming period: from the package's end, or from today when it has ended (as a renewal does)
    start = max(org.plan_expires_at.date(), shop_today())
    end = plans._add_months(
        dt.datetime(start.year, start.month, start.day, tzinfo=dt.UTC), months
    ).date()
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
        "part": part,
        "period": {"from": start, "to": end},
        "pending": pending,
        "dues_out": dues_out,
        "paused": status == "locked",
        # the fine per day, while the late fee can still grow (ADR-201)
        "per_day": day if day > 0 and latefee.applies(org, sched) else Decimal(0),
        "lines": lines,
        "offers": offers,
        "discount": discount,
        "discount_pct": pct,
        "dues": dues,
        "late": late,
        "grace_days": plans.grace_for(org, sched),
        # not charged yet: the last day to pay without it, and what it would be
        "late_soon": (
            {"by": late_on - dt.timedelta(days=1), "amount": latefee.first(sched)}
            if late_on is not None
            and part != "pending"
            and not late
            and latefee.charged(db, org) is None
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


def warnings(t: dict, f: dict, m) -> list[str]:
    """what the shop must not miss (ADR-201): fee of an earlier period, the pause, the late fee"""
    out = []
    owed = f["dues"] + f["late"]
    if f["part"] == "all" and f["pending"]:
        out.append(t["w_pending"].format(x=m(owed)))
    if f["dues_out"]:
        out.append(t["w_pending_out"].format(x=m(f["dues_out"])))
    if f["paused"]:
        out.append(t["w_paused"])
        if f["per_day"] and (f["late"] or f["dues_out"]):
            out.append(t["w_growing"].format(y=m(f["per_day"])))
    soon = f["late_soon"]
    if soon:
        key = "late_soon_day" if f["per_day"] else "late_soon"
        out.append(t[key].format(d=_d(soon["by"]), x=m(soon["amount"]), y=m(f["per_day"])))
    return out


def page(
    db: Session,
    shop: Shop,
    *,
    lang: str | None = None,
    fmt: str = "a4",
    months: int = 1,
    part: str = "all",
) -> str:
    e = html.escape
    lg = lang_of(shop, lang)
    t = T[lg]
    f = facts(db, shop, months, part)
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

    # the coming period with its dates: "1 month" and, beneath it, from – to
    period = f"{e(_months(t, f['months']))}<br>{n(_span(f['period']['from'], f['period']['to']))}"
    rows = ""
    # each earlier period still unpaid on a line of its own, with its dates (ADR-201)
    for x in f["pending"]:
        rows += (
            f"<tr><td>{e(t['dues'])} · {n(x['no'])}</td><td>{n(_span(x['from'], x['to']))}</td>"
            f"<td class='a'>{n(m(x['left']))}</td></tr>"
        )
    tag = f"{e(t['cur'])}: " if f["pending"] else ""
    for x in f["lines"]:
        if x["kind"] == "package":
            name = t["line"].format(plan=_plan(x["key"]))
        else:
            name = t["module"].format(
                x=(x.get("ur") if lg == "ur" else None) or x.get("en") or x["key"]
            )
        rows += f"<tr><td>{tag}{e(name)}</td><td>{period}</td><td class='a'>{n(m(x['amount']))}</td></tr>"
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
    if f["late"]:
        words = (
            t["late_day"].format(n=f["grace_days"], y=m(f["per_day"]))
            if f["per_day"]
            else t["late"].format(n=f["grace_days"])
        )
        rows += f"<tr><td>{e(words)}</td><td></td><td class='a'>{n(m(f['late']))}</td></tr>"
    if f["total"] is not None:
        foot = f"<div class='total'><span>{e(t['total'])}</span><b>{n(m(f['total']))}</b></div>"
    else:
        foot = f"<p class='choose'>{e(t['choose'])}</p>"

    pays = _pay_lines(db)
    warn = "".join(f"<p class='warn'>{e(x)}</p>" for x in warnings(t, f, m))
    pay = (
        f"<div class='pay'><h2>{e(t['pay'])}</h2><ul>"
        + "".join(f"<li>{n(x)}</li>" for x in pays)
        + f"<li>{e(t['link'])}: {n(f['fees_url'])}</li></ul>"
        + (f"<p class='muted'>{e(t['after'])}</p>" if pays else "")
        + f"<p class='muted'>{e(t['cloud'])}</p></div>"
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
        f'<div class="warns">{warn}</div>'
        f'<table class="list"><thead><tr><th>{e(t["what"])}</th><th>{e(t["period"])}</th>'
        f'<th class="a">{e(t["amount"])}</th></tr></thead><tbody>{rows}</tbody></table>{foot}{pay}'
        f'<p class="thanks">{e(t["thanks"])}</p>'
        f'<div class="contact">{contact_html}</div>'
        f'<button onclick="print()">{e(t["print"])}</button></body></html>'
    )


def message(
    db: Session, shop: Shop, *, lang: str | None = None, months: int = 1, part: str = "all"
) -> dict:
    """the words for WhatsApp, in the asked language, and the number they go to"""
    lg = lang_of(shop, lang)
    t = T[lg]
    f = facts(db, shop, months, part)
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
        for x in f["pending"]:
            span = _span(x["from"], x["to"]) or x["no"]
            out.append(t["m_pend"].format(p=span, x=m(x["left"])))
        if f["part"] != "pending":
            span = _span(f["period"]["from"], f["period"]["to"])
            out.append(t["m_fee"].format(m=f"{_months(t, f['months'])}, {span}", x=m(fee)))
        if f["late"]:
            out.append(t["m_late"].format(x=m(f["late"])))
        if f["dues"] or f["late"] or f["part"] == "pending":
            out.append(t["m_total"].format(x=m(f["total"])))
    else:
        out.append(t["m_packs"])
        out += [f"• {_plan(x['plan'])}: {m(x['amount'])}" for x in f["offers"]]
    pays = _pay_lines(db)
    if pays:
        out += ["", f"{t['pay']}:"] + [f"• {x}" for x in pays] + [t["after"]]
    out += ["", f"{t['link']}:", f["fees_url"]]
    warns = warnings(t, f, m)
    if warns:
        out += ["", *warns]
    out.append(t["cloud"])
    out += ["", f"{t['contact']}:", *contact_lines(brand)]
    return {
        "text": "\n".join(out),
        "phone": wa_number(f["phone"]) if f["phone"] else None,
        "no": f["no"],
        "lang": lg,
    }
