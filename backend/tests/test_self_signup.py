"""ADR-157: a shopkeeper opens his own shop on a free trial; the limits that go with it."""

import datetime as dt

import pytest

from app.core.config import settings
from app.modules.auth import selfsignup
from app.modules.auth.models import Organisation, Shop
from app.modules.plan import clockguard
from tests.conftest import Actor
from tests.test_provider_console import _admin, _pay

SHOP = {"shop_name": "Ali Mobiles", "owner_name": "Ali", "city": "Lahore", "password": "secret123"}


@pytest.fixture()
def open_signup(monkeypatch):
    clockguard.reset_for_tests()
    monkeypatch.setattr(settings, "public_signup", False)
    monkeypatch.setattr(settings, "self_signup", True)
    monkeypatch.setattr(selfsignup, "_per_ip", selfsignup.FailureLimiter(3, 86_400))


def _open(client, phone, ip="39.40.1.1", **extra):
    return client.post(
        "/api/v1/auth/signup",
        json={**SHOP, "phone": phone, **extra},
        headers={"x-forwarded-for": f"{ip}, 10.0.0.2"},
    )


def test_closed_unless_switched_on(client, monkeypatch):
    monkeypatch.setattr(settings, "public_signup", False)
    assert client.get("/api/v1/public/info").json()["self_signup"] is False
    r = _open(client, "03011110001")
    assert r.status_code == 403 and r.json()["error"]["code"] == "signup_closed"


def test_a_shop_of_the_tests_has_no_trial(owner, db):
    """PUBLIC_SIGNUP (dev / tests) keeps making shops without an expiry"""
    org = db.get(Shop, __import__("uuid").UUID(owner.shop_id)).organisation
    assert org.plan_expires_at is None and org.signup_source is None and org.grace_days is None


def test_own_shop_runs_its_trial_then_locks_and_a_fee_opens_it(
    client, db, open_signup, monkeypatch
):
    assert client.get("/api/v1/public/info").json()["self_signup"] is True
    monkeypatch.setattr(selfsignup, "trial_days", lambda db: 7)
    r = _open(client, "03011110002", source="Facebook")
    assert r.status_code == 201, r.text
    body = r.json()
    plan = body["me"]["plan"]
    assert plan["plan"] == "trial" and plan["days_left"] == 7 and plan["status"] == "due_soon"
    me = Actor(client, body["tokens"], body["me"])
    org = db.get(Shop, __import__("uuid").UUID(me.shop_id)).organisation
    assert org.signup_source == "facebook" and org.grace_days == 0
    party = {"name": "Ahmed", "phone": "03001234567", "kinds": ["customer"]}
    assert me.post("/api/v1/parties", json=party).status_code == 201

    # the same number never gets a second shop — and so never a second trial
    assert _open(client, "03011110002").json()["error"]["code"] == "phone_taken"

    # the day after the trial: reads only, no days of grace
    org.plan_expires_at = dt.datetime.now(dt.UTC) - dt.timedelta(days=1)
    db.commit()
    assert me.get("/api/v1/me").json()["plan"]["status"] == "locked"
    r = me.post("/api/v1/parties", json={**party, "name": "Bilal", "phone": "03001234568"})
    assert r.status_code == 403 and r.json()["error"]["code"] == "plan_expired"
    assert len(me.get("/api/v1/parties").json()) == 1

    # the provider sees where it came from, and the first fee opens it with the usual grace
    monkeypatch.setattr(settings, "self_signup", False)
    monkeypatch.setattr(settings, "public_signup", True)  # the tests' way to make the provider
    admin = _admin(client, monkeypatch)
    row = next(s for s in admin.get("/api/v1/admin/shops").json() if s["id"] == me.shop_id)
    assert row["signup_source"] == "facebook" and row["plan_status"] == "locked"
    v = admin.get("/api/v1/admin/visits?days=7").json()
    assert v["shops"] == 1 and {s["source"]: s["shops"] for s in v["sources"]} == {"facebook": 1}
    _pay(admin, me.shop_id, 2500, "cash", months=1)
    db.expire_all()
    org = db.get(Organisation, org.id)
    assert org.grace_days is None
    assert me.get("/api/v1/me").json()["plan"]["status"] in ("ok", "due_soon")
    assert (
        me.post(
            "/api/v1/parties", json={**party, "name": "Bilal", "phone": "03001234568"}
        ).status_code
        == 201
    )


def test_limits_per_address_and_per_day(client, open_signup, monkeypatch):
    for i in range(3):
        assert _open(client, f"0301222000{i}").status_code == 201
    r = _open(client, "03012220009")
    assert r.status_code == 429 and r.json()["error"]["code"] == "signup_busy"
    # another address is not held back by it …
    assert _open(client, "03012220010", ip="39.40.9.9").status_code == 201
    # … until the day's total is reached
    monkeypatch.setattr(settings, "self_signup_daily", 4)
    assert _open(client, "03012220011", ip="39.40.7.7").json()["error"]["code"] == "signup_busy"


def test_the_number_is_proved_when_otp_is_on(client, open_signup, monkeypatch):
    monkeypatch.setattr(settings, "signup_otp", True)
    r = _open(client, "03013330001")
    assert r.status_code == 400 and r.json()["error"]["code"] == "otp_required"


def test_a_one_pc_install_is_not_the_website(client, open_signup, monkeypatch):
    monkeypatch.setattr(settings, "local_mode", True)
    assert selfsignup.is_open() is False
    assert client.get("/api/v1/public/info").json()["self_signup"] is False
