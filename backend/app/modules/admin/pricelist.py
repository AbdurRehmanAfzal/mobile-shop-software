"""The price list (owner 2026-12-28, ADR-204): what the provider sends a shopkeeper who asks "how
much?" — every package with its monthly fee, its one-time setup and what it holds, the price for
years paid at once, modules sold on their own, the add-on services and the free trial. An A4 page,
an 80 mm slip and the same as WhatsApp words.

Every figure is the provider's own prices (Super admin → Website prices, `public/pricing.py`) worked
out the way a payment works them (`order.sale_pct`, `order.durations`): a running sale comes off the
list price, a year's price is twelve months less the discount for years.

The provider may shape one list for one shopkeeper: which packages and which parts it shows, whom it
is for, a note, and an offered monthly price per package (printed beside the list price, crossed
out). An offered price is only words on this paper — it is never stored and never charged; a shop's
own price is still set in its sheet (`fee_deal`, ADR-098)."""

import datetime as dt
import html
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.clock import today as shop_today
from app.modules.admin import modules as mods
from app.modules.admin.logincard import site_of
from app.modules.auth.profile import THERMAL_INK
from app.modules.plan import billing, order
from app.modules.plan.renewal_invoice import contact_lines, logo_html
from app.modules.public import pricing

LANGS = ("en", "ur", "roman")
PARTS = ("features", "setup", "years", "modules", "addons", "trial")

# the module names in Roman Urdu (`modules.MODULES` holds English and Urdu)
ROMAN = {
    "accessories": "Accessories aur ghariyan (ginti wala stock)",
    "repairs": "Repairing",
    "expenses": "Kharche aur din band",
    "held_sales": "Sale hold karna",
    "tax": "Bill par tax",
    "exchange": "Exchange (purana phone le kar naya)",
    "reports": "Munafa aur reports",
    "exports": "Download aur share (PDF / Excel)",
    "notifications": "WhatsApp messages aur yaad-dihani",
    "loans": "Amanat (doosri dukaan ko phone)",
    "installments": "Qistein",
    "attendance": "Staff ki hazri",
    "ai": "Assistant aur tasveer se parhna (AI)",
    "login_activity": "Login ki activity",
    "laptops": "Laptop (naye aur purane)",
    "no_mobiles": "Mobile ke baghair (sirf accessories / laptop)",
}

# what every package has (no module switches it off)
CORE = {
    "en": [
        "Sale bills on 80 mm or A4, and on WhatsApp",
        "Buying from dealers; stock with IMEI and history",
        "Used phone check: ID card, PTA, IMEI, the seller's signature",
        "Khata: what customers and dealers owe",
        "Len-den and old balances",
        "Cash and bank, day by day",
        "Barcode stickers and scanning",
        "Returns",
        "Staff logins, with the owner's switches",
        "Web, Android app and computer; Urdu, Roman Urdu or English",
    ],
    "ur": [
        "سیل بل 80 ملی میٹر یا A4 پر، اور واٹس ایپ پر",
        "ڈیلر سے خرید؛ آئی ایم ای آئی اور تاریخ کے ساتھ اسٹاک",
        "استعمال شدہ فون کی جانچ: شناختی کارڈ، پی ٹی اے، آئی ایم ای آئی، بیچنے والے کے دستخط",
        "کھاتہ: گاہکوں اور ڈیلروں کا ادھار",
        "لین دین اور پرانا بقایا",
        "کیش اور بینک، دن بہ دن",
        "بارکوڈ اسٹیکر اور اسکین",
        "واپسی",
        "عملے کے لاگ اِن، مالک کے سوئچ کے ساتھ",
        "ویب، اینڈرائیڈ ایپ اور کمپیوٹر؛ اردو، رومن اردو یا انگریزی",
    ],
    "roman": [
        "Sale bill 80 mm ya A4 par, aur WhatsApp par",
        "Dealer se khareed; IMEI aur history ke saath stock",
        "Used phone check: shanakhti card, PTA, IMEI, bechne wale ke dastakhat",
        "Khata: gahakon aur dealers ka udhaar",
        "Len-den aur purana baqaya",
        "Cash aur bank, din ba din",
        "Barcode sticker aur scanning",
        "Wapsi (returns)",
        "Staff ke login, maalik ke switch ke saath",
        "Web, Android app aur computer; Urdu, Roman Urdu ya English",
    ],
}

T = {
    "en": {
        "title": "Price list",
        "product": "Mobile Shop software",
        "for": "For",
        "date": "Date",
        "month": "a month",
        "setup": "One-time setup",
        "offer": "Your price",
        "has": "Everything in every package",
        "plus": "This package adds",
        "years": "Paid for years at once",
        "year1": "1 year",
        "yearn": "{n} years",
        "off": "{p} off",
        "pack": "Package",
        "modules": "Modules you can add to a package",
        "addons": "Services",
        "per_month": "a month",
        "per_year": "a year",
        "per_once": "once",
        "trial": "Try it free for {n} days first: no payment, no card.",
        "sale": "Sale: {p} off the list price{u}.",
        "sale_until": " until {d}",
        "contact": "Contact",
        "start": "To start: send us a message on WhatsApp.",
        "print": "Print",
    },
    "ur": {
        "title": "قیمتوں کی فہرست",
        "product": "موبائل شاپ سافٹ ویئر",
        "for": "برائے",
        "date": "تاریخ",
        "month": "ماہانہ",
        "setup": "ایک بار سیٹ اپ",
        "offer": "آپ کے لیے قیمت",
        "has": "ہر پیکج میں یہ سب",
        "plus": "اس پیکج میں مزید",
        "years": "سالوں کی ایک ساتھ ادائیگی",
        "year1": "1 سال",
        "yearn": "{n} سال",
        "off": "{p} رعایت",
        "pack": "پیکج",
        "modules": "پیکج کے ساتھ لگنے والے ماڈیول",
        "addons": "سروسز",
        "per_month": "ماہانہ",
        "per_year": "سالانہ",
        "per_once": "ایک بار",
        "trial": "پہلے {n} دن مفت آزمائیں: نہ ادائیگی، نہ کارڈ۔",
        "sale": "سیل: فہرست کی قیمت پر {p} رعایت{u}۔",
        "sale_until": " {d} تک",
        "contact": "رابطہ",
        "start": "شروع کرنے کے لیے: ہمیں واٹس ایپ پر میسج کریں۔",
        "print": "پرنٹ",
    },
    "roman": {
        "title": "Price list",
        "product": "Mobile Shop software",
        "for": "Baraye",
        "date": "Tareekh",
        "month": "mahana",
        "setup": "Aik dafa setup",
        "offer": "Aap ke liye qeemat",
        "has": "Har package mein yeh sab",
        "plus": "Is package mein mazeed",
        "years": "Saalon ki aik saath adaigi",
        "year1": "1 saal",
        "yearn": "{n} saal",
        "off": "{p} riayat",
        "pack": "Package",
        "modules": "Package ke saath lagne wale modules",
        "addons": "Services",
        "per_month": "mahana",
        "per_year": "saalana",
        "per_once": "aik dafa",
        "trial": "Pehle {n} din free azmayein: na adaigi, na card.",
        "sale": "Sale: list ki qeemat par {p} riayat{u}.",
        "sale_until": " {d} tak",
        "contact": "Rabta",
        "start": "Shuru karne ke liye: humein WhatsApp par message karein.",
        "print": "Print",
    },
}


def _d(v) -> Decimal:
    return Decimal(str(v or 0))


def module_name(key: str, lg: str) -> str:
    if lg == "roman":
        return ROMAN.get(key) or mods.MODULES[key]["en"]
    return mods.MODULES[key][lg]


def clean_plans(raw: str | None) -> list[str]:
    want = [x.strip() for x in (raw or "").split(",") if x.strip()]
    out = [p for p in pricing.PAID if p in want]
    return out or list(pricing.PAID)


def clean_parts(raw: str | None) -> list[str]:
    if raw is None:
        return list(PARTS)
    want = {x.strip() for x in raw.split(",")}
    return [p for p in PARTS if p in want]


def facts(
    db: Session,
    *,
    plans_: list[str],
    offers: dict[str, Decimal] | None = None,
) -> dict:
    """the figures of the list: list price, the price after a running sale, an offered price, the
    setup fee, the modules a package holds beyond the smallest one, and the price for years"""
    p = pricing.get(db)
    sale = order.sale_pct(p)
    offers = offers or {}
    base = set(mods.PLAN_DEFAULTS[pricing.PAID[0]])
    packs = []
    for key in plans_:
        listed = _d(p["prices"][key])
        now = order._off(listed, sale)
        offered = offers.get(key)
        price = offered if offered is not None else now
        years = []
        for term in order.durations(p):
            if not term["years"]:
                continue
            gross = price * term["months"]
            off = order._rupees(gross * term["discount_pct"] / 100)
            years.append(
                {
                    "years": term["years"],
                    "pct": term["discount_pct"],
                    "total": gross - off,
                    "per_month": order._rupees((gross - off) / term["months"]),
                }
            )
        packs.append(
            {
                "key": key,
                "list_price": listed,
                "price": price,
                "offered": offered is not None,
                "on_sale": offered is None and sale > 0,
                "setup": _d(p.get("setup_fee", {}).get(key)),
                "modules": list(mods.PLAN_DEFAULTS[key]),
                "extra": [k for k in mods.PLAN_DEFAULTS[key] if k not in base],
                "years": years,
            }
        )
    in_all = set.intersection(*(set(x["modules"]) for x in packs)) if packs else set()
    sold = [
        {"key": k, "price": order._off(_d(v), sale)}
        for k, v in p.get("module_prices", {}).items()
        if k in mods.MODULES and _d(v) > 0 and k not in in_all
    ]
    return {
        "packs": packs,
        "base": sorted(base, key=list(mods.MODULES).index),
        "modules": sold,
        "addons": p.get("addons", []),
        "trial_days": int(p.get("trial_days") or 0),
        "sale": {"pct": sale, "until": p.get("sale_until") or None} if sale else None,
        "brand": billing.brand(db),
    }


def _money(v: Decimal) -> str:
    return f"Rs {int(v):,}"


def _plan(key: str) -> str:
    return key.capitalize()


def _per(t: dict, per: str) -> str:
    return t.get(f"per_{per}", per)


def _addon_name(a: dict, lg: str) -> str:
    return (a.get(lg) or a.get("roman") or a.get("en") or "").strip()


def _sale_line(t: dict, sale: dict | None) -> str:
    if not sale:
        return ""
    u = ""
    if sale.get("until"):
        until = dt.date.fromisoformat(str(sale["until"])[:10]).strftime("%d-%m-%Y")
        u = t["sale_until"].format(d=until)
    return t["sale"].format(p=f"{sale['pct']}%", u=u)


def page(
    db: Session,
    *,
    lang: str = "roman",
    fmt: str = "a4",
    plans_: list[str],
    parts: list[str],
    to: str = "",
    note: str = "",
    offers: dict[str, Decimal] | None = None,
) -> str:
    e = html.escape
    lg = lang if lang in LANGS else "roman"
    t = T[lg]
    f = facts(db, plans_=plans_, offers=offers)
    brand = f["brand"]
    thermal = fmt == "thermal"
    n = lambda v: f'<span class="n">{e(str(v))}</span>'
    want = set(parts)

    cards = []
    for x in f["packs"]:
        price = n(_money(x["price"]))
        was = (
            f'<s class="was">{n(_money(x["list_price"]))}</s> '
            if (x["offered"] or x["on_sale"]) and x["price"] != x["list_price"]
            else ""
        )
        tag = f'<p class="tag">{e(t["offer"])}</p>' if x["offered"] else ""
        setup = (
            f'<p class="setup">{e(t["setup"])}: {n(_money(x["setup"]))}</p>'
            if "setup" in want and x["setup"] > 0
            else ""
        )
        extra = (
            f'<p class="plus">{e(t["plus"])}:</p><ul>'
            + "".join(f"<li>{e(module_name(k, lg))}</li>" for k in x["extra"])
            + "</ul>"
            if "features" in want and x["extra"]
            else ""
        )
        cards.append(
            f'<div class="pack"><h2>{e(_plan(x["key"]))}</h2>{tag}'
            f'<p class="price">{was}{price} <span class="per">{e(t["month"])}</span></p>'
            f"{setup}{extra}</div>"
        )
    core = ""
    if "features" in want:
        items = CORE[lg] + [module_name(k, lg) for k in f["base"]]
        core = (
            f'<h3>{e(t["has"])}</h3><ul class="core">'
            + "".join(f"<li>{e(x)}</li>" for x in items)
            + "</ul>"
        )
    years = ""
    if "years" in want and f["packs"] and f["packs"][0]["years"]:
        head = "".join(f"<th>{e(_plan(x['key']))}</th>" for x in f["packs"])
        rows = ""
        for i, term in enumerate(f["packs"][0]["years"]):
            label = t["year1"] if term["years"] == 1 else t["yearn"].format(n=term["years"])
            off = (
                f" <small>{e(t['off']).format(p=n(str(term['pct']) + '%'))}</small>"
                if term["pct"]
                else ""
            )
            cells = "".join(f"<td>{n(_money(x['years'][i]['total']))}</td>" for x in f["packs"])
            rows += f"<tr><th>{e(label)}{off}</th>{cells}</tr>"
        years = (
            f'<h3>{e(t["years"])}</h3><table class="grid"><tr><th>{e(t["pack"])}</th>{head}</tr>'
            f"{rows}</table>"
        )
    sold = ""
    if "modules" in want and f["modules"]:
        sold = (
            f'<h3>{e(t["modules"])}</h3><table class="list">'
            + "".join(
                f"<tr><td>{e(module_name(m['key'], lg))}</td>"
                f'<td class="r">{n(_money(m["price"]))} {e(t["per_month"])}</td></tr>'
                for m in f["modules"]
            )
            + "</table>"
        )
    addons = ""
    if "addons" in want and f["addons"]:
        addons = (
            f'<h3>{e(t["addons"])}</h3><table class="list">'
            + "".join(
                f"<tr><td>{e(_addon_name(a, lg))}</td>"
                f'<td class="r">{n(_money(_d(a["price"])))} {e(_per(t, a["per"]))}</td></tr>'
                for a in f["addons"]
            )
            + "</table>"
        )
    trial = (
        f'<p class="trial">{e(t["trial"].format(n=f["trial_days"]))}</p>'
        if "trial" in want and f["trial_days"] > 0
        else ""
    )
    sale = _sale_line(t, f["sale"])
    sale_html = (
        f'<p class="sale">{e(sale)}</p>' if sale and any(x["on_sale"] for x in f["packs"]) else ""
    )
    who = f'<p class="for">{e(t["for"])}: <b>{e(to)}</b></p>' if to else ""
    note_html = f'<p class="note">{e(note)}</p>' if note else ""
    contact = "".join(f"<span>{n(x)}</span>" for x in contact_lines(brand))
    side = "right" if lg == "ur" else "left"
    font = "'Noto Nastaliq Urdu',serif" if lg == "ur" else "'Inter','Segoe UI',system-ui,sans-serif"
    common = (
        ".n{font-family:'Inter','Segoe UI',system-ui,sans-serif;direction:ltr;unicode-bidi:isolate}"
        ".brand{display:inline-flex;align-items:center;gap:10px}.bname{font-weight:800}"
        "table{width:100%;border-collapse:collapse}ul{margin:0;padding:0;list-style:none}"
        f"th,td{{text-align:{side};vertical-align:top}}.r{{text-align:end;white-space:nowrap}}"
        "s.was{opacity:.7;font-weight:500}@media print{button{display:none}}"
    )
    if thermal:
        style = (
            "@page{size:80mm auto;margin:3mm}"
            f"body{{font-family:{font};width:72mm;margin:0 auto;font-size:12px}}*{{box-sizing:border-box}}"
            + common
            + ".top{text-align:center}.brand{flex-direction:column;display:flex;gap:3px}"
            ".mark{width:34px;height:34px}.logo{max-height:42px;max-width:60%}.bname{font-size:16px}"
            "h1{font-size:15px;text-align:center;margin:5px 0;padding:3px 0;border-top:1px solid #000;"
            "border-bottom:1px solid #000}.for,.date{margin:2px 0;text-align:center}"
            ".pack{border:2px solid #000;border-radius:8px;padding:5px 7px;margin:6px 0}"
            "h2{font-size:15px;margin:0}.price{font-size:16px;font-weight:800;margin:2px 0}"
            ".per{font-size:11px}.tag,.setup,.plus{margin:2px 0}.pack li:before,.core li:before{content:'• '}"
            "h3{font-size:13px;margin:7px 0 3px;border-bottom:1px dashed #000}"
            ".grid th,.grid td,.list td{padding:2px 0;font-size:11px}"
            ".sale,.trial,.note{margin:6px 0;padding:4px;border:1px dashed #000;text-align:center}"
            ".contact{margin-top:6px;border-top:1px dashed #000;padding-top:4px;text-align:center}"
            ".contact span{display:block}" + THERMAL_INK
        )
    else:
        cols = max(1, min(3, len(f["packs"])))
        style = (
            "@page{size:A4;margin:12mm}"
            f"body{{font-family:{font};max-width:760px;margin:22px auto;padding:0 18px;color:#1B1F24;"
            "font-size:13.5px;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}"
            + common
            + ".top{display:flex;justify-content:space-between;align-items:center;gap:12px;"
            "border-bottom:3px solid #1E6B45;padding-bottom:10px}"
            ".logo{max-height:52px;max-width:220px}.bname{font-size:22px}.sub{margin:0;color:#5b6470}"
            "h1{font-size:24px;margin:14px 0 2px;color:#1E6B45}.for,.date{margin:0;color:#5b6470}"
            f".packs{{display:grid;grid-template-columns:repeat({cols},1fr);gap:12px;margin:14px 0}}"
            ".pack{border:1px solid #e3ded3;border-top:6px solid #1E6B45;border-radius:16px;"
            "padding:14px;background:#fff;break-inside:avoid}"
            "h2{font-size:18px;margin:0}.price{font-size:22px;font-weight:800;color:#1E6B45;margin:4px 0}"
            ".per{font-size:12px;color:#5b6470;font-weight:600}.tag{margin:2px 0 0;color:#C8A14F;"
            "font-weight:800;font-size:12px}.setup{margin:2px 0;color:#5b6470;font-size:12.5px}"
            ".plus{margin:8px 0 2px;font-weight:700;font-size:12.5px}"
            ".pack li,.core li{padding:2px 0;font-size:12.5px}.pack li:before,.core li:before{"
            "content:'✓ ';color:#1E6B45;font-weight:800}"
            "h3{font-size:14px;margin:16px 0 6px;color:#1E6B45}"
            ".core{columns:2;column-gap:18px}"
            ".grid th,.grid td{border-bottom:1px solid #eee8dc;padding:6px 4px}.grid tr:first-child th{"
            "color:#5b6470;font-weight:600}.list td{border-bottom:1px solid #eee8dc;padding:6px 4px}"
            ".sale{margin:12px 0;padding:8px 12px;border-radius:12px;background:#f8ebd3;color:#6B4000;"
            "font-weight:700}.trial{margin:14px 0 0;padding:10px 12px;border-radius:12px;"
            "background:#DDEFE3;color:#14482F;font-weight:700}.note{margin:12px 0 0;padding:10px 12px;"
            "border-radius:12px;border:1px dashed #C8A14F}"
            ".contact{margin-top:16px;padding-top:10px;border-top:1px solid #e3ded3;display:flex;"
            "flex-wrap:wrap;gap:4px 16px;color:#5b6470;font-size:12.5px}"
        )
    lang_attr, direction = ("ur", "rtl") if lg == "ur" else ("en", "ltr")
    return (
        f'<!doctype html><html lang="{lang_attr}" dir="{direction}"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>{e(t['title'])} · {e(brand['name'])}</title><style>{style}</style></head><body>"
        f'<div class="top">{logo_html(brand, thermal=thermal)}<p class="sub">{e(t["product"])}</p></div>'
        f'<h1>{e(t["title"])}</h1>{who}<p class="date">{e(t["date"])}: '
        f"{n(shop_today().strftime('%d-%m-%Y'))}</p>{sale_html}"
        f'<div class="packs">{"".join(cards)}</div>{core}{years}{sold}{addons}{trial}{note_html}'
        f'<p class="start">{e(t["start"])}</p><div class="contact">{contact}</div>'
        f'<button onclick="print()">{e(t["print"])}</button></body></html>'
    )


def message(
    db: Session,
    *,
    lang: str = "roman",
    plans_: list[str],
    parts: list[str],
    to: str = "",
    note: str = "",
    offers: dict[str, Decimal] | None = None,
    site: str | None = None,
) -> dict:
    lg = lang if lang in LANGS else "roman"
    t = T[lg]
    f = facts(db, plans_=plans_, offers=offers)
    brand = f["brand"]
    want = set(parts)
    out = [f"*{brand['name']} — {t['product']}*", f"*{t['title']}*"]
    if to:
        out.append(f"{t['for']}: {to}")
    sale = _sale_line(t, f["sale"])
    if sale and any(x["on_sale"] for x in f["packs"]):
        out += ["", sale]
    for x in f["packs"]:
        out += ["", f"*{_plan(x['key'])}*"]
        if (x["offered"] or x["on_sale"]) and x["price"] != x["list_price"]:
            label = t["offer"] if x["offered"] else t["month"]
            out.append(f"{label}: {_money(x['price'])} (~{_money(x['list_price'])}~) {t['month']}")
        else:
            out.append(f"{_money(x['price'])} {t['month']}")
        if "setup" in want and x["setup"] > 0:
            out.append(f"{t['setup']}: {_money(x['setup'])}")
        if "years" in want:
            for y in x["years"]:
                label = t["year1"] if y["years"] == 1 else t["yearn"].format(n=y["years"])
                off = f" ({t['off'].format(p=str(y['pct']) + '%')})" if y["pct"] else ""
                out.append(f"{label}: {_money(y['total'])}{off}")
        if "features" in want and x["extra"]:
            out.append(f"{t['plus']}: " + ", ".join(module_name(k, lg) for k in x["extra"]))
    if "features" in want:
        out += ["", f"*{t['has']}*", *[f"• {x}" for x in CORE[lg]]]
        out += [f"• {module_name(k, lg)}" for k in f["base"]]
    if "modules" in want and f["modules"]:
        out += ["", f"*{t['modules']}*"]
        out += [
            f"• {module_name(m['key'], lg)}: {_money(m['price'])} {t['per_month']}"
            for m in f["modules"]
        ]
    if "addons" in want and f["addons"]:
        out += ["", f"*{t['addons']}*"]
        out += [
            f"• {_addon_name(a, lg)}: {_money(_d(a['price']))} {_per(t, a['per'])}"
            for a in f["addons"]
        ]
    if "trial" in want and f["trial_days"] > 0:
        out += ["", t["trial"].format(n=f["trial_days"])]
    if note:
        out += ["", note]
    out += ["", t["start"], site_of(site, brand), "", f"{t['contact']}:", *contact_lines(brand)]
    return {"text": "\n".join(out), "phone": None, "no": "", "lang": lg}
