"""The login card (owner 2026-12-20, ADR-198): a shopkeeper changed his phone or laptop and asks
the provider how to get in again. A card the provider sends at any time — the shop, the owner, the
number he logs in with, the web address and the Android app — in the shape of a visiting card,
with what else OOP Solutions does on its back. A4 (in colour) or an 80 mm slip, and the same as
WhatsApp words.

It never shows a password or a PIN: those exist only as hashes. The card says what to do when the
password is forgotten (the provider sets a new one, as before). Nothing is stored."""

import html
import re

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.pk import wa_number
from app.modules.auth.models import Shop
from app.modules.auth.profile import THERMAL_INK
from app.modules.plan import billing
from app.modules.plan.renewal_invoice import contact_lines, lang_of, logo_html, owner_of

SITE = re.compile(r"^https?://[A-Za-z0-9.-]+(:\d+)?$")

T = {
    "en": {
        "title": "Login card",
        "product": "Mobile Shop software",
        "shop": "Shop",
        "owner": "Owner",
        "login": "Login number",
        "web": "Open in a browser",
        "app": "Android app",
        "pw": "Password",
        "pw_own": "The one you set yourself. We cannot see it.",
        "forgot": "Forgotten it? Message us and we set a new one for you.",
        "steps": "On a new phone or laptop: open the address, type the login number and your password.",
        "services": "What else we do",
        "contact": "Contact",
        "print": "Print",
        "s": [
            "Websites and online stores",
            "AI chatbot for your customers",
            "AI voice agent that answers calls",
            "Automation of daily work",
            "Shop and POS software",
        ],
    },
    "ur": {
        "title": "لاگ اِن کارڈ",
        "product": "موبائل شاپ سافٹ ویئر",
        "shop": "دکان",
        "owner": "مالک",
        "login": "لاگ اِن نمبر",
        "web": "براؤزر میں کھولیں",
        "app": "اینڈرائیڈ ایپ",
        "pw": "پاس ورڈ",
        "pw_own": "وہی جو آپ نے خود رکھا تھا۔ ہم اسے نہیں دیکھ سکتے۔",
        "forgot": "بھول گئے؟ ہمیں میسج کریں، ہم نیا پاس ورڈ لگا دیں گے۔",
        "steps": "نئے فون یا لیپ ٹاپ پر: ایڈریس کھولیں، لاگ اِن نمبر اور اپنا پاس ورڈ لکھیں۔",
        "services": "ہم اور کیا کرتے ہیں",
        "contact": "رابطہ",
        "print": "پرنٹ",
        "s": [
            "ویب سائٹ اور آن لائن اسٹور",
            "آپ کے گاہکوں کے لیے AI چیٹ بوٹ",
            "کال کا جواب دینے والا AI وائس ایجنٹ",
            "روز کے کام کی آٹومیشن",
            "دکان اور POS سافٹ ویئر",
        ],
    },
    "roman": {
        "title": "Login card",
        "product": "Mobile Shop software",
        "shop": "Dukaan",
        "owner": "Malik",
        "login": "Login number",
        "web": "Browser mein kholein",
        "app": "Android app",
        "pw": "Password",
        "pw_own": "Wohi jo aap ne khud rakha tha. Hum use nahin dekh sakte.",
        "forgot": "Bhool gaye? Humein message karein, hum naya password laga denge.",
        "steps": "Naye phone ya laptop par: address kholein, login number aur apna password likhein.",
        "services": "Hum aur kya karte hain",
        "contact": "Rabta",
        "print": "Print",
        "s": [
            "Websites aur online stores",
            "Aap ke customers ke liye AI chatbot",
            "Call ka jawab dene wala AI voice agent",
            "Roz ke kaam ki automation",
            "Dukaan aur POS software",
        ],
    },
}


def services_of(brand: dict, lg: str) -> list[str]:
    """the services typed in the provider's profile for this language, else the built-in lines"""
    return (brand.get("services") or {}).get(lg) or T[lg]["s"]


def site_of(site: str | None, brand: dict) -> str:
    """the address the shop opens: the one the provider's screen is on, else the server's own"""
    for raw in (site, settings.public_url, settings.saas_url):
        url = (raw or "").strip().rstrip("/")
        if SITE.match(url):
            return url
    sites = brand.get("sites") or []
    return f"https://{sites[1] if len(sites) > 1 else sites[0]}"


def facts(db: Session, shop: Shop, site: str | None) -> dict:
    owner = owner_of(db, shop)
    brand = billing.brand(db)
    url = site_of(site, brand)
    return {
        "shop": shop.name,
        "city": shop.city or "",
        "owner": owner.name if owner else "",
        "login": owner.phone if owner else "",
        "site": url,
        "app": f"{url}/app.apk",
        "brand": brand,
    }


def page(
    db: Session, shop: Shop, *, lang: str | None = None, fmt: str = "a4", site: str | None = None
) -> str:
    e = html.escape
    lg = lang_of(shop, lang)
    t = T[lg]
    f = facts(db, shop, site)
    brand = f["brand"]
    thermal = fmt == "thermal"
    n = lambda v: f'<span class="n">{e(str(v))}</span>'
    rows = [
        (t["shop"], e(", ".join(x for x in (f["shop"], f["city"]) if x))),
        (t["owner"], e(f["owner"] or "-")),
        (t["login"], f'<b class="big">{n(f["login"] or "-")}</b>'),
        (t["web"], n(f["site"].split("://", 1)[1])),
        (t["app"], n(f["app"].split("://", 1)[1])),
        (t["pw"], f"{e(t['pw_own'])}<br>{e(t['forgot'])}"),
    ]
    body = "".join(f"<tr><th>{e(k)}</th><td>{v}</td></tr>" for k, v in rows)
    services = "".join(f"<li>{e(x)}</li>" for x in services_of(brand, lg))
    contact_html = "".join(f"<span>{n(x)}</span>" for x in contact_lines(brand))
    tagline = f'<p class="sub">{e(brand["tagline"])}</p>' if brand.get("tagline") else ""
    side = "right" if lg == "ur" else "left"
    font = "'Noto Nastaliq Urdu',serif" if lg == "ur" else "'Inter','Segoe UI',system-ui,sans-serif"
    common = (
        ".n{font-family:'Inter','Segoe UI',system-ui,sans-serif;direction:ltr;unicode-bidi:isolate}"
        ".brand{display:inline-flex;align-items:center;gap:10px}.bname{font-weight:800}"
        "table{width:100%;border-collapse:collapse}ul{margin:0;padding:0;list-style:none}"
        f"th,td{{text-align:{side};vertical-align:top}}"
        "@media print{button{display:none}}"
    )
    if thermal:
        style = (
            "@page{size:80mm auto;margin:3mm}"
            f"body{{font-family:{font};width:72mm;margin:0 auto;font-size:12px}}"
            + common
            + ".card{border:2px solid #000;border-radius:8px;padding:6px 7px;margin-bottom:6px}"
            ".brand{flex-direction:column;gap:3px;display:flex}.mark{width:34px;height:34px}"
            ".logo{max-height:42px;max-width:60%}.bname{font-size:16px}.top{text-align:center}"
            ".sub{margin:0;text-align:center}h1{font-size:14px;margin:5px 0 4px;padding:3px 0;"
            "text-align:center;border-top:1px solid #000;border-bottom:1px solid #000}"
            "*{box-sizing:border-box}tr,th,td{display:block}th{padding:3px 0 0;font-size:11px}"
            "td{padding:0 0 2px;overflow-wrap:anywhere}.big{font-size:17px}"
            ".steps{margin:5px 0 0;border-top:1px dashed #000;padding-top:4px}"
            "h2{font-size:13px;margin:0 0 3px;text-align:center}"
            ".sv li{padding:1px 0}.sv li:before{content:'• '}"
            ".contact{margin-top:5px;border-top:1px dashed #000;padding-top:4px;text-align:center}"
            ".contact span{display:block}" + THERMAL_INK
        )
    else:
        style = (
            "@page{size:A4;margin:14mm}"
            f"body{{font-family:{font};max-width:560px;margin:26px auto;padding:0 20px;color:#0f172a;"
            "font-size:14px;line-height:1.45}"
            + common
            + ".card{border-radius:22px;padding:22px 24px;margin-bottom:18px;break-inside:avoid;"
            "-webkit-print-color-adjust:exact;print-color-adjust:exact}"
            ".front{background:#fff;border:1px solid #e2e8f0;border-top:8px solid #065f46;"
            "box-shadow:0 10px 30px rgba(15,23,42,.08)}"
            ".top{display:flex;justify-content:space-between;align-items:center;gap:12px}"
            ".logo{max-height:52px;max-width:220px}.bname{font-size:22px}"
            ".sub{margin:0;color:#64748b;font-size:12.5px}"
            "h1{font-size:13px;margin:16px 0 8px;color:#065f46;text-transform:uppercase;letter-spacing:1px}"
            "th{font-weight:500;color:#64748b;width:34%;padding:6px 0}td{padding:6px 0;font-weight:600}"
            ".big{font-size:22px;color:#065f46}"
            ".steps{margin:12px 0 0;padding:10px 12px;border-radius:12px;background:#ecfdf5;"
            "color:#065f46;font-weight:600;font-size:13px}"
            ".back{background:#0f172a;color:#fff}.back .bname{color:#fff}.back .sub{color:#cbd5e1;margin-top:6px}"
            "h2{font-size:13px;margin:14px 0 8px;color:#6ee7b7;text-transform:uppercase;letter-spacing:1px}"
            ".sv{display:grid;grid-template-columns:1fr 1fr;gap:8px}"
            ".sv li{padding:9px 12px;border-radius:12px;background:rgba(255,255,255,.08);font-weight:600;"
            "font-size:13px}"
            ".contact{margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.18);"
            "display:flex;flex-wrap:wrap;gap:4px 16px;font-size:12.5px;color:#cbd5e1}"
        )
    lang_attr, direction = ("ur", "rtl") if lg == "ur" else ("en", "ltr")
    back_logo = logo_html(brand, thermal=thermal)
    return (
        f'<!doctype html><html lang="{lang_attr}" dir="{direction}"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>{e(t['title'])} · {e(f['shop'])}</title><style>{style}</style></head><body>"
        f'<div class="card front"><div class="top">{logo_html(brand, thermal=thermal)}'
        f'<p class="sub">{e(t["product"])}</p></div><h1>{e(t["title"])}</h1>'
        f'<table>{body}</table><p class="steps">{e(t["steps"])}</p></div>'
        f'<div class="card back"><div class="top">{back_logo}</div>{tagline}<h2>{e(t["services"])}</h2>'
        f'<ul class="sv">{services}</ul><div class="contact">{contact_html}</div></div>'
        f'<button onclick="print()">{e(t["print"])}</button></body></html>'
    )


def message(db: Session, shop: Shop, *, lang: str | None = None, site: str | None = None) -> dict:
    lg = lang_of(shop, lang)
    t = T[lg]
    f = facts(db, shop, site)
    brand = f["brand"]
    out = [
        f"*{brand['name']} — {t['product']}*",
        f"{t['title']}: {f['shop']}",
        "",
        f"{t['login']}: {f['login'] or '-'}",
        f"{t['web']}: {f['site']}",
        f"{t['app']}: {f['app']}",
        f"{t['pw']}: {t['pw_own']}",
        t["forgot"],
        "",
        f"*{t['services']}*",
        *[f"• {x}" for x in services_of(brand, lg)],
        "",
        f"{t['contact']}:",
        *contact_lines(brand),
    ]
    return {
        "text": "\n".join(out),
        "phone": wa_number(f["login"]) if f["login"] else None,
        "no": f["login"] or "",
        "lang": lg,
    }
