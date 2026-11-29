"""Owner 2026-11-27 (ADR-147): the owner's security PIN. Nothing is locked until the owner sets a
PIN and chooses an area; a locked area is taken away from the owner's reads until the right PIN
gives a short unlock; wrong tries are counted in the database."""

import datetime as dt
import uuid

from app.modules.privacy import service
from app.modules.privacy.models import ShopPrivacy
from tests.conftest import login
from tests.test_crud import _party
from tests.test_payments import _sale
from tests.test_reports_owner import A

P = "/api/v1/privacy"


def _world(owner, cat):
    cust = _party(owner, name="Ahmed Khan", phone="03219876543", kinds=("customer",))
    dealer = _party(owner, name="Rehman Traders", phone="03005555555", kinds=("supplier",))
    return cust, dealer, _sale(owner, cat, cust, A, 50000, 30000)


def _lock(owner, pin="4821", **areas):
    assert owner.put(f"{P}/pin", json={"pin": pin}).status_code == 200
    r = owner.put(f"{P}/areas", json={"pin": pin, "areas": areas})
    assert r.status_code == 200, r.text
    return r.json()


def _open(owner, pin="4821"):
    r = owner.post(f"{P}/unlock", json={"pin": pin})
    assert r.status_code == 200, r.text
    return {"X-Unlock": r.json()["token"]}


def test_nothing_is_locked_by_default(owner, cat, db):
    cust, _dealer, _inv = _world(owner, cat)
    st = owner.get(P).json()
    assert st["applies"] and not st["has_pin"] and not st["locked"]
    assert not any(st["areas"].values())
    assert (
        db.get(ShopPrivacy, uuid.UUID(owner.shop_id)) is None
    )  # no row until the owner sets a PIN
    me = owner.get("/api/v1/me").json()["user"]
    assert me["locked"] == [] and "view_profit" in me["caps"]
    assert owner.get("/api/v1/reports/dashboard").json()["profit_today"] is not None
    assert owner.get(f"/api/v1/parties/{cust['id']}/khata").status_code == 200
    # a PIN alone locks nothing
    assert owner.put(f"{P}/pin", json={"pin": "4821"}).json()["locked"] is False
    assert owner.get("/api/v1/reports/dashboard").json()["profit_today"] is not None
    # areas need the PIN first, and the PIN is 4 to 8 digits
    assert owner.put(f"{P}/pin", json={"pin": "12"}).status_code == 422
    assert owner.put(f"{P}/pin", json={"pin": "abcd"}).status_code == 422


def test_locked_areas_and_one_unlock_opens_all(owner, cat, db):
    cust, dealer, inv = _world(owner, cat)
    st = _lock(owner, profit=True, ledger=True, export=True, dealer_totals=True)
    assert st["locked"] and st["areas"]["profit"] and not st["areas"]["cost"]
    row = db.get(ShopPrivacy, uuid.UUID(owner.shop_id))
    assert row.pin_hash.startswith("$2") and "4821" not in row.pin_hash  # hashed, never plain

    me = owner.get("/api/v1/me").json()["user"]
    assert "view_profit" in me["locked"] and "view_profit" not in me["caps"]
    assert "view_cost" in me["caps"]
    assert owner.get("/api/v1/reports/dashboard").json()["profit_today"] is None
    for url in (
        "/api/v1/reports/profit-loss",
        f"/api/v1/parties/{cust['id']}/khata",
        f"/api/v1/ledger/parties/{cust['id']}/statement",
        "/api/v1/exports/sales?format=csv",
        "/api/v1/exports/sales?format=pdf",
        f"/api/v1/parties/{cust['id']}/khata-report",
    ):
        r = owner.get(url)
        assert r.status_code == 403 and r.json()["error"]["code"] == "locked", url
    assert owner.get(f"/api/v1/parties/{dealer['id']}").json()["balance"] is None
    # the counter goes on: a customer's slip, a new payment
    assert owner.get(f"/api/v1/sales/{inv['id']}/receipt").status_code == 200
    r = owner.post(
        "/api/v1/payments",
        json={"party_id": cust["id"], "direction": "in", "amount": 1000, "method": "cash"},
    )
    assert r.status_code == 201, r.text

    h = _open(owner)
    assert owner.get(P, headers=h).json()["locked"] is False
    assert owner.get("/api/v1/me", headers=h).json()["user"]["locked"] == []
    assert owner.get("/api/v1/reports/dashboard", headers=h).json()["profit_today"] is not None
    assert owner.get(f"/api/v1/parties/{cust['id']}/khata", headers=h).status_code == 200
    head = owner.get("/api/v1/exports/sales?format=csv", headers=h).text.splitlines()[0]
    assert "Profit" in head
    assert owner.get(f"/api/v1/parties/{dealer['id']}", headers=h).json()["balance"] is not None
    # without the header the same login is locked again (another tab, a refresh)
    assert owner.get(f"/api/v1/parties/{cust['id']}/khata").status_code == 403


def test_unlock_ends_with_time_and_with_the_pin(owner, cat, monkeypatch):
    _world(owner, cat)
    _lock(owner, ledger=True)
    h = _open(owner)
    url = "/api/v1/reports/trial-balance"
    assert owner.get(url, headers=h).status_code == 200
    # a made-up or foreign token opens nothing
    assert owner.get(url, headers={"X-Unlock": "x.y.z"}).status_code == 403

    # the PIN changed: the old unlock stops; changing needs the current PIN
    assert owner.put(f"{P}/pin", json={"pin": "9090"}).status_code == 422
    assert owner.put(f"{P}/pin", json={"pin": "9090", "current_pin": "0000"}).status_code == 403
    assert owner.put(f"{P}/pin", json={"pin": "9090", "current_pin": "4821"}).status_code == 200
    assert owner.get(url, headers=h).status_code == 403
    h = _open(owner, "9090")
    assert owner.get(url, headers=h).status_code == 200

    # time runs out
    import app.core.security as sec

    real = sec.datetime

    class Past(real):
        @classmethod
        def now(cls, tz=None):
            return real.now(tz) - dt.timedelta(minutes=30)

    monkeypatch.setattr(sec, "datetime", Past)
    old = _open(owner, "9090")
    monkeypatch.setattr(sec, "datetime", real)
    assert owner.get(url, headers=old).status_code == 403

    # the PIN removed while unlocked: nothing is locked any more
    assert owner.post(f"{P}/pin/remove", json={"pin": "9090"}).status_code == 200
    st = owner.get(P).json()
    assert not st["has_pin"] and not st["locked"] and not any(st["areas"].values())
    assert owner.get(url).status_code == 200


def test_wrong_pin_is_counted_in_the_database(owner, cat, db):
    _lock(owner, ledger=True)
    for left in (4, 3, 2, 1):
        r = owner.post(f"{P}/unlock", json={"pin": "0000"})
        assert r.status_code == 403 and r.json()["error"]["code"] == "pin_wrong"
        assert str(left) in r.json()["error"]["message_en"]
    assert owner.post(f"{P}/unlock", json={"pin": "0000"}).status_code == 429
    # closed for a few minutes: even the right PIN waits
    assert owner.post(f"{P}/unlock", json={"pin": "4821"}).status_code == 429
    assert owner.get(P).json()["wait_seconds"] > 0
    db.expire_all()
    row = db.get(ShopPrivacy, uuid.UUID(owner.shop_id))
    assert row.locked_until is not None  # in the database: a restart does not forget it
    # the wait is over
    row.locked_until = service.utcnow() - dt.timedelta(seconds=1)
    db.commit()
    assert owner.post(f"{P}/unlock", json={"pin": "4821"}).status_code == 200
    # every wrong try and the unlock are in the audit log, never the PIN
    log = owner.get("/api/v1/audit?entity=privacy").text
    assert "pin_wrong" in log and "unlock" in log and "4821" not in log and "0000" not in log


def test_staff_are_not_the_pins_business(client, owner, cat):
    cust, _dealer, _inv = _world(owner, cat)
    _lock(owner, ledger=True, export=True)
    owner.post(
        "/api/v1/staff",
        json={
            "name": "Counter Boy",
            "phone": "03451119901",
            "password": "secret123",
            "role": "salesman",
        },
    )
    sm = login(client, "03451119901")
    assert sm.get(P).json() == {"applies": False}
    # the lock is the owner's: a salesman is governed by his own switches (ADR-146) …
    assert sm.get(f"/api/v1/parties/{cust['id']}/khata").status_code == 200
    # … and cannot unlock or change anything with any PIN
    assert sm.post(f"{P}/unlock", json={"pin": "4821"}).status_code == 403
    assert sm.put(f"{P}/areas", json={"pin": "4821", "areas": {}}).status_code == 403
    assert sm.put(f"{P}/pin", json={"pin": "1111"}).status_code == 403
    # another shop's owner is not touched by this shop's lock
    from tests.conftest import signup

    other = signup(client, phone="03119876543", shop_name="Other Shop")
    assert other.get(P).json()["locked"] is False


def test_a_link_made_while_unlocked_opens_its_page(owner, cat):
    _world(owner, cat)
    _lock(owner, export=True)
    path = "/api/v1/exports/sales?format=csv"
    locked = owner.post("/api/v1/auth/link", json={"path": path}).json()["url"]
    assert owner.client.get(locked).status_code == 403
    h = _open(owner)
    opened = owner.post("/api/v1/auth/link", json={"path": path}, headers=h).json()["url"]
    assert owner.client.get(opened).status_code == 200
