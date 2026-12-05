"""ADR-170: the provider freezes a customer that is not using its account — nobody of theirs can
sign in until it is opened again; nothing else about the customer changes."""

import datetime as dt
import uuid

from tests.conftest import login
from tests.test_plan_reminders import _admin

A = "/api/v1/admin"


def test_freeze_and_open_again(client, owner, other_owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    owner.post(
        "/api/v1/staff",
        json={"name": "Sales", "phone": "03451112299", "password": "secret123", "role": "salesman"},
    )
    salesman = login(client, "03451112299")
    assert owner.get("/api/v1/parties").status_code == 200

    r = admin.post(
        f"{A}/shops/{owner.shop_id}/freeze", json={"reason": "not using it; will call back"}
    )
    assert r.status_code == 200, r.text
    assert r.json()["frozen_at"] and r.json()["frozen_reason"] == "not using it; will call back"
    assert (
        admin.post(f"{A}/shops/{owner.shop_id}/freeze", json={}).json()["error"]["code"]
        == "already_frozen"
    )

    # the logins that were open stop at once, for the owner and his staff, and a new login is refused
    for who in (owner, salesman):
        r = who.get("/api/v1/parties")
        assert r.status_code == 401 and r.json()["error"]["code"] == "shop_frozen"
    r = client.post("/api/v1/auth/login", json={"phone": "03001234567", "password": "secret123"})
    assert r.status_code == 401 and r.json()["error"]["code"] == "shop_frozen"
    assert "paused" in r.json()["error"]["message_en"]
    # another customer is not touched; the frozen one is still in the provider's list, marked
    assert other_owner.get("/api/v1/parties").status_code == 200
    row = next(s for s in admin.get(f"{A}/shops").json() if s["id"] == owner.shop_id)
    assert row["frozen_at"] and row["deleted_at"] is None
    # the provider can still look inside it
    assert admin.post(f"{A}/shops/{owner.shop_id}/enter").status_code == 200

    r = admin.post(f"{A}/shops/{owner.shop_id}/unfreeze", json={})
    assert (
        r.status_code == 200 and r.json()["frozen_at"] is None and r.json()["frozen_reason"] is None
    )
    assert (
        admin.post(f"{A}/shops/{owner.shop_id}/unfreeze", json={}).json()["error"]["code"]
        == "not_frozen"
    )
    assert (
        client.post(
            "/api/v1/auth/login", json={"phone": "03001234567", "password": "secret123"}
        ).status_code
        == 200
    )
    assert owner.get("/api/v1/parties").status_code == 200


def test_the_frozen_days_can_be_given_back(client, owner, db, monkeypatch):
    from app.modules.auth.models import Organisation, Shop

    admin = _admin(client, monkeypatch)
    admin.post(f"{A}/shops/{owner.shop_id}/freeze", json={})
    org = db.get(Organisation, db.get(Shop, uuid.UUID(owner.shop_id)).organisation_id)
    end = dt.datetime(2027, 1, 31, tzinfo=dt.UTC)
    org.plan_expires_at = end
    org.frozen_at = org.frozen_at - dt.timedelta(days=10)
    db.commit()
    admin.post(f"{A}/shops/{owner.shop_id}/unfreeze", json={"give_back_days": True})
    db.refresh(org)
    got = (
        org.plan_expires_at
        if org.plan_expires_at.tzinfo
        else org.plan_expires_at.replace(tzinfo=dt.UTC)
    )
    assert dt.timedelta(days=10) <= got - end < dt.timedelta(days=10, minutes=5)


def test_who_may_freeze_and_what(client, owner, other_owner, monkeypatch):
    # a shop owner is not the provider
    assert owner.post(f"{A}/shops/{other_owner.shop_id}/freeze", json={}).status_code in (403, 404)
    admin = _admin(client, monkeypatch)
    # the provider's own shop is never frozen; a customer in the bin is restored first
    assert (
        admin.post(f"{A}/shops/{admin.shop_id}/freeze", json={}).json()["error"]["code"]
        == "own_shop"
    )
    name = next(s for s in admin.get(f"{A}/shops").json() if s["id"] == other_owner.shop_id)["name"]
    assert (
        admin.post(
            f"{A}/shops/{other_owner.shop_id}/delete", json={"confirm_name": name}
        ).status_code
        == 200
    )
    assert (
        admin.post(f"{A}/shops/{other_owner.shop_id}/freeze", json={}).json()["error"]["code"]
        == "already_deleted"
    )
