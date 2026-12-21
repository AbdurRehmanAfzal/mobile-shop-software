"""Owner 2026-12-20 (ADR-197): the renewal invoice the provider sends a shop whose package is about
to end — A4 and 80 mm, with the provider's name and contact lines, and the WhatsApp words. It is
derived: the fee is the fees page's own quote and nothing is stored or posted."""

import uuid

from app.modules.admin import fees, profile
from app.modules.auth.models import Shop
from app.modules.auth.profile import THERMAL_INK
from tests.test_plan_reminders import _admin, _expire_in

A = "/api/v1/admin"


def _url(owner):
    return f"{A}/shops/{owner.shop_id}/renewal-invoice"


def test_the_invoice_says_who_what_and_how_much_in_both_sizes(client, db, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    _expire_in(db, owner, 7)
    shop = db.get(Shop, uuid.UUID(owner.shop_id))
    shop.address, shop.city = "Shop 12, Hall Road", "Lahore"
    db.commit()
    a4 = admin.get(_url(owner), params={"lang": "en"})
    assert a4.status_code == 200, a4.text
    for word in (
        "Renewal invoice",
        "Test Mobile",
        "Shop 12, Hall Road, Lahore",
        "Owner",
        "03001234567",
        "Pro package",
        "7 days left",
        "2,500",  # the shop's own agreed fee, from the quote
        "RN-",
        *profile.DEFAULTS["sites"],
        profile.DEFAULTS["name"],
        profile.DEFAULTS["email"],
        profile.DEFAULTS["phone"],
    ):
        assert word in a4.text, word
    assert "size:A4" in a4.text and THERMAL_INK not in a4.text
    slip = admin.get(_url(owner), params={"lang": "en", "format": "thermal"})
    assert slip.status_code == 200 and "80mm" in slip.text and "2,500" in slip.text
    # the black-ink rule ends the slip's style (ADR-135) and the slip has no filled band
    style = slip.text.split("<style>")[1].split("</style>")[0]
    assert style.endswith(THERMAL_INK) and "background:#065f46" not in style
    assert 'fill="#065f46"' not in slip.text
    assert admin.get(_url(owner), params={"format": "x"}).status_code == 422


def test_it_follows_the_shops_language_and_the_months_asked(client, db, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    _expire_in(db, owner, 3)
    own = admin.get(_url(owner))  # a new shop's language is Urdu
    assert 'dir="rtl"' in own.text and "تجدید کا بل" in own.text
    roman = admin.get(_url(owner), params={"lang": "roman"})
    assert (
        'dir="ltr"' in roman.text and "Renewal ka bill" in roman.text and "3 din baqi" in roman.text
    )
    year = admin.get(_url(owner), params={"lang": "en", "months": 12})
    q = admin.post(
        f"{A}/shops/{owner.shop_id}/quote",
        json={"plan": "pro", "modules": [], "addons": [], "months": 12},
    )
    assert q.status_code == 200, q.text
    total = f"{float(q.json()['total']):,.0f}"
    assert (
        "12 months" in year.text
        and "1 month" in admin.get(_url(owner), params={"lang": "en"}).text
        and total in year.text
    )


def test_fee_still_unpaid_is_added_and_an_ended_package_says_so(client, db, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    _expire_in(db, owner, -2)
    r = admin.post(f"{A}/shops/{owner.shop_id}/credit", json={"months": 1, "amount": 2500})
    assert r.status_code == 201, r.text
    org = db.get(Shop, uuid.UUID(owner.shop_id)).organisation
    db.refresh(org)
    left = org.plan_expires_at
    page = admin.get(_url(owner), params={"lang": "en"})
    assert "Earlier fee still unpaid" in page.text and "5,000" in page.text
    msg = admin.get(_url(owner) + "/message", params={"lang": "en"}).json()
    assert "Earlier fee still unpaid" in msg["text"] and "Total to pay" in msg["text"]
    # nothing was stored or moved by asking
    db.refresh(org)
    assert org.plan_expires_at == left and fees.dues_left(db, org.id) == 2500


def test_the_whatsapp_words(client, db, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    _expire_in(db, owner, 7)
    m = admin.get(_url(owner) + "/message", params={"lang": "roman"}).json()
    assert m["phone"] == "923001234567" and m["lang"] == "roman" and m["no"].startswith("RN-")
    for word in ("OOP Solutions", "Test Mobile", "7 din mein", "2,500", "oopsolutions.com/pos"):
        assert word in m["text"], word
    assert "0000000" not in m["text"]  # a placeholder account or number is never sent
    over = _expire_in(db, owner, -3)
    assert over is not None
    assert (
        "ended 3 days ago"
        in admin.get(_url(owner) + "/message", params={"lang": "en"}).json()["text"]
    )


def test_a_trial_shop_gets_every_packages_price(client, db, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    org = _expire_in(db, owner, 5)
    org.plan, org.monthly_fee = "trial", 0
    db.commit()
    page = admin.get(_url(owner), params={"lang": "en"})
    assert page.status_code == 200, page.text
    assert "Choose a package to continue" in page.text and "Total to pay" not in page.text
    for plan in ("Basic package", "Pro package", "Chain package"):
        assert plan in page.text
    assert (
        "Packages (per month)"
        in admin.get(_url(owner) + "/message", params={"lang": "en"}).json()["text"]
    )


def test_only_the_provider_and_only_a_package_that_ends(client, db, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    assert owner.get(_url(owner)).status_code == 403
    assert owner.get(_url(owner) + "/message").status_code == 403
    org = db.get(Shop, uuid.UUID(owner.shop_id)).organisation
    org.plan_expires_at = None
    db.commit()
    r = admin.get(_url(owner))
    assert r.status_code == 404 and r.json()["error"]["code"] == "no_renewal"


def test_earlier_periods_and_the_coming_one_each_on_its_line(client, db, owner, monkeypatch):
    """ADR-201: a shop that has not paid an earlier period gets a warning, that period on a line
    of its own with its dates, the coming period with its dates — and each can be billed alone"""
    admin = _admin(client, monkeypatch)
    _expire_in(db, owner, 5)
    r = admin.post(f"{A}/shops/{owner.shop_id}/credit", json={"months": 1, "amount": 2500})
    assert r.status_code == 201, r.text
    org = db.get(Shop, uuid.UUID(owner.shop_id)).organisation
    db.refresh(org)
    no = fees.dues(db, org.id, for_provider=False)["rows"][0]["invoice_no"]
    until = org.plan_expires_at
    both = admin.get(_url(owner), params={"lang": "en"}).text
    assert f'Earlier fee still unpaid · <span class="n">{no}</span>' in both
    assert "Current: Pro package" in both and "5,000" in both
    assert "Warning: the fee of an earlier period is still unpaid" in both
    assert f"{until:%d-%m-%Y} – " in both  # the coming period's dates
    # only what is pending
    pend = admin.get(_url(owner), params={"lang": "en", "part": "pending"}).text
    assert no in pend and "Pro package" not in pend and "5,000" not in pend and "2,500" in pend
    # only the coming period: the earlier fee is named, not added
    cur = admin.get(_url(owner), params={"lang": "en", "part": "current", "months": 3}).text
    assert "3 months" in cur and "It is not in this bill" in cur and no not in cur
    msg = admin.get(_url(owner) + "/message", params={"lang": "en"}).json()["text"]
    assert "Earlier fee still unpaid (" in msg and "Warning:" in msg and "Total to pay" in msg
    msg = admin.get(_url(owner) + "/message", params={"lang": "en", "part": "pending"}).json()
    assert "Renewal fee" not in msg["text"] and "Total to pay" in msg["text"]
    assert admin.get(_url(owner), params={"part": "x"}).status_code == 422
    # nothing was stored or moved by any of it
    db.refresh(org)
    assert org.plan_expires_at == until and fees.dues_left(db, org.id) == 2500


def test_pending_alone_needs_something_pending(client, db, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    _expire_in(db, owner, 5)
    r = admin.get(_url(owner), params={"part": "pending"})
    assert r.status_code == 404 and r.json()["error"]["code"] == "no_pending"
