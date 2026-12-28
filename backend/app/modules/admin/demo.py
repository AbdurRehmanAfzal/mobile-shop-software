"""A demo account and its call (owner 2026-12-28, ADR-204). A shopkeeper rings and asks for a demo;
the provider opens a shop for him as before, writes down when he will call to show the software,
and sends him one WhatsApp: the login, the addresses, until when the demo runs and the day and time
of the call.

The password is in the message only when the provider has just typed it (the new-shop form sends
it once, in the request's body): it is put into the words and never stored or logged. Later the
message says what the login card says (the provider sets a new password when one is forgotten).

The call itself is `organisations.demo_call_at` / `demo_note` — a note for the provider, never a
lock or a plan; the control room lists the calls to come (`upcoming`)."""

import datetime as dt
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.pk import wa_number
from app.db.base import utcnow
from app.modules.admin import plans
from app.modules.admin.logincard import facts as card_facts
from app.modules.audit.service import record_audit
from app.modules.auth.models import Organisation, Shop
from app.modules.plan.renewal_invoice import contact_lines, lang_of, owner_of

TZ = ZoneInfo("Asia/Karachi")

DAYS = {
    "en": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    "ur": ["پیر", "منگل", "بدھ", "جمعرات", "جمعہ", "ہفتہ", "اتوار"],
    "roman": ["Peer", "Mangal", "Budh", "Jumeraat", "Juma", "Hafta", "Itwaar"],
}

T = {
    "en": {
        "product": "Mobile Shop software",
        "hello": "Assalam o alaikum {x}!",
        "ready": "Your demo account is ready: {shop}",
        "login": "Login number",
        "pw": "Password",
        "pw_own": "The one we gave you. Forgotten it? Message us and we set a new one.",
        "web": "Open in a browser",
        "app": "Android app",
        "until": "The demo runs until {d}.",
        "call": "We will call you on {day} {d} at {t} and show you the software step by step.",
        "try": "Before the call you can open it and look around yourself.",
        "contact": "Contact",
    },
    "ur": {
        "product": "موبائل شاپ سافٹ ویئر",
        "hello": "السلام علیکم {x}!",
        "ready": "آپ کا ڈیمو اکاؤنٹ تیار ہے: {shop}",
        "login": "لاگ اِن نمبر",
        "pw": "پاس ورڈ",
        "pw_own": "وہی جو ہم نے آپ کو دیا۔ بھول گئے؟ میسج کریں، ہم نیا لگا دیں گے۔",
        "web": "براؤزر میں کھولیں",
        "app": "اینڈرائیڈ ایپ",
        "until": "ڈیمو {d} تک چلے گا۔",
        "call": "ہم آپ کو {day} {d} کو {t} بجے کال کریں گے اور سافٹ ویئر قدم بہ قدم دکھائیں گے۔",
        "try": "کال سے پہلے آپ خود بھی کھول کر دیکھ سکتے ہیں۔",
        "contact": "رابطہ",
    },
    "roman": {
        "product": "Mobile Shop software",
        "hello": "Assalam o alaikum {x}!",
        "ready": "Aap ka demo account tayyar hai: {shop}",
        "login": "Login number",
        "pw": "Password",
        "pw_own": "Wohi jo hum ne aap ko diya. Bhool gaye? Message karein, hum naya laga denge.",
        "web": "Browser mein kholein",
        "app": "Android app",
        "until": "Demo {d} tak chalega.",
        "call": "Hum aap ko {day} {d} ko {t} baje call karenge aur software qadam ba qadam dikhayenge.",
        "try": "Call se pehle aap khud bhi khol kar dekh sakte hain.",
        "contact": "Rabta",
    },
}


def _local(at: dt.datetime) -> dt.datetime:
    if at.tzinfo is None:
        at = at.replace(tzinfo=dt.UTC)
    return at.astimezone(TZ)


def call_words(lg: str, at: dt.datetime) -> dict:
    """the day, the date and the time of the call, in Pakistan's time"""
    x = _local(at)
    return {
        "day": DAYS[lg][x.weekday()],
        "d": x.strftime("%d-%m-%Y"),
        "t": x.strftime("%I:%M %p").lstrip("0"),
    }


def set_call(
    db: Session,
    shop: Shop,
    *,
    at: dt.datetime | None,
    note: str | None,
    by,
) -> None:
    org = shop.organisation
    before = {
        "at": org.demo_call_at.isoformat() if org.demo_call_at else None,
        "note": org.demo_note,
    }
    org.demo_call_at = at
    org.demo_note = (note or "").strip() or None if at else None
    record_audit(
        db,
        shop_id=shop.id,
        user_id=by,
        entity="demo_call",
        entity_id=org.id,
        action="set" if at else "clear",
        before=before,
        after={"at": at.isoformat() if at else None, "note": org.demo_note},
    )


def message(
    db: Session,
    shop: Shop,
    *,
    lang: str | None = None,
    password: str | None = None,
    site: str | None = None,
) -> dict:
    lg = lang_of(shop, lang)
    t = T[lg]
    f = card_facts(db, shop, site)
    brand = f["brand"]
    org = shop.organisation
    out = [f"*{brand['name']} — {t['product']}*", ""]
    if f["owner"]:
        out.append(t["hello"].format(x=f["owner"]))
    out += [
        t["ready"].format(shop=", ".join(x for x in (f["shop"], f["city"]) if x)),
        "",
        f"{t['login']}: {f['login'] or '-'}",
        f"{t['pw']}: {password}" if password else f"{t['pw']}: {t['pw_own']}",
        f"{t['web']}: {f['site']}",
        f"{t['app']}: {f['app']}",
    ]
    if org.plan_expires_at is not None:
        out += ["", t["until"].format(d=_local(org.plan_expires_at).strftime("%d-%m-%Y"))]
    if org.demo_call_at is not None:
        out += ["", t["call"].format(**call_words(lg, org.demo_call_at)), t["try"]]
    out += ["", f"{t['contact']}:", *contact_lines(brand)]
    return {
        "text": "\n".join(out),
        "phone": wa_number(f["login"]) if f["login"] else None,
        "no": f["login"] or "",
        "lang": lg,
    }


def upcoming(db: Session, *, now: dt.datetime | None = None) -> list[dict]:
    """the calls to make: from yesterday on (a missed one stays in sight for a day), soonest first"""
    now = now or utcnow()
    since = now - dt.timedelta(days=1)
    rows = []
    for org in db.scalars(
        select(Organisation)
        .where(
            Organisation.demo_call_at.is_not(None),
            Organisation.demo_call_at >= since,
            Organisation.is_active.is_(True),
        )
        .order_by(Organisation.demo_call_at)
        .limit(200)
    ).all():
        shop = db.scalar(
            select(Shop).where(Shop.organisation_id == org.id).order_by(Shop.created_at)
        )
        if shop is None:
            continue
        owner = owner_of(db, shop)
        at = (
            org.demo_call_at if org.demo_call_at.tzinfo else org.demo_call_at.replace(tzinfo=dt.UTC)
        )
        rows.append(
            {
                "shop_id": str(shop.id),
                "shop": shop.name,
                "city": shop.city,
                "owner": owner.name if owner else None,
                "phone": owner.phone if owner else None,
                "at": at,
                "note": org.demo_note,
                "plan": org.plan,
                "days_left": plans.days_left(org),
                "past": at < now,
            }
        )
    return rows
