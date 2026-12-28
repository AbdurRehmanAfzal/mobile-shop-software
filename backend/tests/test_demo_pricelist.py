"""Owner 2026-12-28 (ADR-204): a demo account with the day and time of its call, the price list
the provider sends a shopkeeper (shaped for him, never stored), and the renewal invoice going out
on WhatsApp by itself a week before a package ends."""

import datetime as dt
import uuid

from app.db.base import utcnow
from app.modules.auth.models import Shop
from app.modules.auth.profile import THERMAL_INK
from app.modules.notifications import jobs
from app.modules.notifications.models import JobRun, Message
from app.modules.plan import clockguard, ending_wa
from app.modules.public import pricing
from tests.test_plan_reminders import _admin, _expire_in

A = "/api/v1/admin"
PW = "demo4321"


def _new_demo(admin, *, at, days=7, phone="03211234567"):
    r = admin.post(
        f"{A}/shops",
        json={
            "shop_name": "Demo Mobiles",
            "city": "Lahore",
            "owner_name": "Bilal Ahmed",
            "phone": phone,
            "password": PW,
            "locale": "ur",
            "plan": "trial",
            "demo_call_at": at,
            "demo_note": "wants accessories",
            "demo_days": days,
        },
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_a_demo_account_has_its_call_and_one_message(client, db, monkeypatch):
    admin = _admin(client, monkeypatch)
    # Tuesday 29-12-2026, 16:30 in Pakistan
    shop = _new_demo(admin, at="2026-12-29T11:30:00Z")
    assert (
        shop["demo_call_at"].startswith("2026-12-29T11:30")
        and shop["demo_note"] == "wants accessories"
    )
    assert shop["plan"] == "trial" and shop["days_left"] == 7
    m = admin.post(
        f"{A}/shops/{shop['id']}/demo-message", json={"lang": "roman", "password": PW}
    ).json()
    assert m["phone"] == "923211234567" and m["lang"] == "roman"
    for word in (
        "Assalam o alaikum Bilal Ahmed",
        "Demo Mobiles, Lahore",
        "Login number: 03211234567",
        f"Password: {PW}",
        "/app.apk",
        "Mangal 29-12-2026 ko 4:30 PM baje call",
    ):
        assert word in m["text"], word
    assert "wants accessories" not in m["text"]  # the note is the provider's own
    # later, without the password: it is never kept anywhere
    later = admin.post(f"{A}/shops/{shop['id']}/demo-message", json={"lang": "en"}).json()
    assert PW not in later["text"] and "we set a new one" in later["text"]
    assert "Tuesday 29-12-2026 at 4:30 PM" in later["text"]
    ur = admin.post(f"{A}/shops/{shop['id']}/demo-message", json={}).json()
    assert ur["lang"] == "ur" and "منگل" in ur["text"]
    rows = db.query(Message).all()
    assert not any(PW in (x.body or "") for x in rows)


def test_the_calls_list_and_changing_a_call(client, monkeypatch):
    admin = _admin(client, monkeypatch)
    soon = (utcnow() + dt.timedelta(hours=3)).isoformat()
    shop = _new_demo(admin, at=soon)
    calls = admin.get(f"{A}/demo-calls").json()
    assert [c["shop"] for c in calls] == ["Demo Mobiles"]
    assert calls[0]["phone"] == "03211234567" and calls[0]["past"] is False
    later = (utcnow() + dt.timedelta(days=2)).isoformat()
    r = admin.put(f"{A}/shops/{shop['id']}/demo-call", json={"at": later, "note": "after Asr"})
    assert r.status_code == 200 and r.json()["demo_note"] == "after Asr"
    assert (
        admin.put(f"{A}/shops/{shop['id']}/demo-call", json={"at": None}).json()["demo_call_at"]
        is None
    )
    assert admin.get(f"{A}/demo-calls").json() == []
    log = admin.get("/api/v1/audit", params={"entity": "demo_call"})
    assert log.status_code in (200, 403)


def test_the_price_list_is_the_providers_prices(client, monkeypatch):
    admin = _admin(client, monkeypatch)
    p = pricing.DEFAULTS
    r = admin.get(f"{A}/price-list", params={"lang": "en"})
    assert r.status_code == 200, r.text
    for word in (
        "Price list",
        "Basic",
        "Pro",
        "Chain",
        f"Rs {p['prices']['basic']:,}",
        f"Rs {p['setup_fee']['chain']:,}",
        "Used phone check",
        "Repairs",  # Pro adds it
        "Paid for years at once",
        # a year of Basic: 12 months less 5 per cent
        f"Rs {int(p['prices']['basic'] * 12 * 0.95):,}",
        "Priority support",
        f"Try it free for {p['trial_days']} days",
    ):
        assert word in r.text, word
    slip = admin.get(f"{A}/price-list", params={"format": "thermal"})
    style = slip.text.split("<style>")[1].split("</style>")[0]
    assert "80mm" in style and style.endswith(THERMAL_INK)
    m = admin.get(f"{A}/price-list/message").json()
    assert m["lang"] == "roman" and "*Basic*" in m["text"] and "mahana" in m["text"]


def test_a_list_shaped_for_one_shopkeeper(client, db, monkeypatch):
    admin = _admin(client, monkeypatch)
    params = {
        "lang": "en",
        "plans": "pro",
        "parts": "features,trial",
        "to": "Ali Mobiles",
        "note": "Valid this week",
        "pro": 4000,
    }
    page = admin.get(f"{A}/price-list", params=params).text
    assert "Ali Mobiles" in page and "Valid this week" in page and "Your price" in page
    assert "Rs 4,000" in page and "<s" in page and "Rs 5,000" in page
    assert ">Basic<" not in page and ">Chain<" not in page
    assert "One-time setup" not in page and "Paid for years" not in page and "Services" not in page
    msg = admin.get(f"{A}/price-list/message", params=params).json()["text"]
    assert "Your price: Rs 4,000 (~Rs 5,000~)" in msg and "Basic" not in msg
    # never stored: the provider's prices stay as they were
    assert admin.get(f"{A}/pricing").json()["prices"]["pro"] == 5000


def test_only_the_provider(client, owner, monkeypatch):
    _admin(client, monkeypatch)
    for path in ("/price-list", "/price-list/message", "/demo-calls", "/plan-ending"):
        assert owner.get(A + path).status_code == 403
    r = owner.post(f"{A}/shops/{owner.shop_id}/demo-message", json={})
    assert r.status_code == 403


def _at_11(now=None):
    """11 in the morning in Pakistan, today"""
    n = now or utcnow()
    return n.replace(hour=6, minute=0, second=0, microsecond=0)


def test_the_renewal_invoice_goes_once_a_week_before(client, db, owner, monkeypatch):
    clockguard.reset_for_tests()
    admin = _admin(client, monkeypatch)
    org = _expire_in(db, owner, 20)
    assert ending_wa.sweep(db, _at_11()) == 0  # not yet
    _expire_in(db, owner, 7)
    assert ending_wa.sweep(db, _at_11().replace(hour=3)) == 0  # 8 in the morning: not yet
    assert ending_wa.sweep(db, _at_11()) == 1
    assert ending_wa.sweep(db, _at_11()) == 0  # once for this ending
    m = db.query(Message).filter(Message.event_type == "plan_ending").one()
    home = db.get(Shop, m.shop_id)
    assert home.name == "OOP Admin"  # the provider's own outbox, not the shop's
    assert (
        m.recipient == "923001234567"
        and m.status == "queued"
        and m.link.startswith("https://wa.me/")
    )
    assert m.template_key == "plan_ending" and m.document_id == org.id
    assert "Renewal invoice" in m.body or "تجدید" in m.body
    # the control room sees it
    ov = admin.get(f"{A}/plan-ending").json()
    assert ov["days"] == 7 and ov["trial_days"] == 2 and ov["recent"][0]["shop"] == "Test Mobile"
    # a renewal moves the end: the next ending gets its own message
    _expire_in(db, owner, 5)
    assert ending_wa.sweep(db, _at_11()) == 1
    assert db.query(JobRun).filter(JobRun.job == ending_wa.JOB).count() == 2


def test_not_when_off_paid_waiting_frozen_or_the_providers_own(client, db, owner, monkeypatch):
    clockguard.reset_for_tests()
    admin = _admin(client, monkeypatch)
    org = _expire_in(db, owner, 3)
    # switched off
    b = admin.get(f"{A}/billing").json()
    admin.put(
        f"{A}/billing",
        json={"schedule": {**b["schedule"], "auto_wa_days": 0, "auto_wa_trial_days": 0}},
    )
    assert ending_wa.sweep(db, _at_11()) == 0
    admin.put(f"{A}/billing", json={"schedule": {**b["schedule"], "auto_wa_days": 7}})
    # frozen
    org.frozen_at = utcnow()
    db.commit()
    assert ending_wa.sweep(db, _at_11()) == 0
    org.frozen_at = None
    db.commit()
    # the provider's own shop ending is never messaged
    home = db.query(Shop).filter(Shop.name == "OOP Admin").one()
    home.organisation.plan_expires_at = utcnow() + dt.timedelta(days=2)
    home.organisation.plan = "pro"
    db.commit()
    assert [s.name for _, s, _ in ending_wa.due(db, _at_11(), {"auto_wa_days": 7})] == [
        "Test Mobile"
    ]


def test_a_trial_is_told_two_days_before(client, db, monkeypatch):
    clockguard.reset_for_tests()
    admin = _admin(client, monkeypatch)
    shop = _new_demo(admin, at=(utcnow() + dt.timedelta(days=1)).isoformat(), days=7)
    assert ending_wa.sweep(db, _at_11()) == 0  # a 7-day demo is not told on its first day
    org = db.get(Shop, uuid.UUID(shop["id"])).organisation
    org.plan_expires_at = utcnow() + dt.timedelta(days=2)
    db.commit()
    assert ending_wa.sweep(db, _at_11()) == 1


def test_the_tick_runs_it(client, db, monkeypatch):
    clockguard.reset_for_tests()
    assert "plan_ending" in jobs.tick(db)
