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


def _said(rows: list[dict]) -> str:
    """what the audit rows say — their action and what they kept — without the ids and times:
    a random id or a time can hold the digits of a PIN by chance (it failed CI on 2026-12-02)"""
    return str([(r["action"], r["before"], r["after"]) for r in rows])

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
    log = _said(owner.get("/api/v1/audit?entity=privacy").json())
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


# ---- phase 3: the Settings and Staff pages behind the PIN (ADR-148) ----------------------------


def test_settings_area_locks_reading_and_changing(client, owner, cat):
    made = owner.post(
        "/api/v1/staff",
        json={
            "name": "Counter Boy",
            "phone": "03451119902",
            "password": "secret123",
            "role": "salesman",
        },
    ).json()
    _lock(owner, settings=True)
    me = owner.get("/api/v1/me").json()["user"]
    assert "manage_settings" in me["locked"] and "manage_staff" in me["locked"]

    def locked(r):
        return r.status_code == 403 and r.json()["error"]["code"] == "locked"

    # the staff list, and changing a staff member (his switches, his password)
    assert locked(owner.get("/api/v1/staff"))
    assert locked(owner.patch(f"/api/v1/staff/{made['id']}", json={"access": {}}))
    assert locked(
        owner.post(
            "/api/v1/staff",
            json={
                "name": "X Y",
                "phone": "03451119903",
                "password": "secret123",
                "role": "salesman",
            },
        )
    )
    assert locked(owner.get("/api/v1/audit"))
    # the counter is not the Settings page: selling, people, the dashboard go on
    assert owner.get("/api/v1/reports/dashboard").status_code == 200
    assert owner.get("/api/v1/parties").status_code == 200
    # paying the software's fee is never behind the PIN
    assert owner.get("/api/v1/fees").status_code == 200

    h = _open(owner)
    assert owner.get("/api/v1/staff", headers=h).status_code == 200
    r = owner.patch(f"/api/v1/staff/{made['id']}", json={"name": "Counter Man"}, headers=h)
    assert r.status_code == 200 and r.json()["name"] == "Counter Man"
    # the protection itself cannot be switched off without the PIN, locked or not
    assert owner.put(f"{P}/areas", json={"pin": "0000", "areas": {}}).status_code == 403
    assert owner.get(P).json()["areas"]["settings"] is True


# ---- phase 4: a forgotten PIN, reset through the provider (ADR-148) ----------------------------

SUPER = "03009990001"


def test_forgot_pin_through_the_provider(client, owner, cat, db, monkeypatch):
    from tests.conftest import signup

    monkeypatch.setattr("app.core.config.settings.superuser_phones", SUPER, raising=False)
    admin = signup(client, phone=SUPER, shop_name="Provider")
    A_ = "/api/v1/admin/pin-resets"

    # nothing to reset without a PIN
    assert owner.post(f"{P}/forgot").status_code == 422
    _lock(owner, ledger=True)
    old_hash = db.get(ShopPrivacy, uuid.UUID(owner.shop_id)).pin_hash

    # the owner asks; asking twice is one request
    assert owner.post(f"{P}/forgot").json() == {"reset": "pending"}
    assert owner.post(f"{P}/forgot").json() == {"reset": "pending"}
    assert owner.get(P).json()["reset"] == "pending"
    # only the provider sees the requests: shop, owner, phone, time — nothing of the PIN
    assert owner.get(A_).status_code == 403
    rows = admin.get(A_).json()
    assert len(rows) == 1 and rows[0]["shop_name"] == "Test Mobile" and rows[0]["phone"]
    assert "pin" not in str(rows).lower() and old_hash not in str(rows)
    rid = rows[0]["id"]

    # no code yet
    assert owner.post(f"{P}/reset", json={"code": "12345678", "pin": "7777"}).status_code == 422
    # approved: a one-time code, shown once, kept as a hash
    assert owner.post(f"{A_}/{rid}/approve").status_code == 403
    done = admin.post(f"{A_}/{rid}/approve").json()
    code = done["code"]
    assert done["status"] == "approved" and len(code) == 8 and done["minutes"] == 30
    assert admin.post(f"{A_}/{rid}/approve").status_code == 409
    assert admin.get(A_).json() == []
    db.expire_all()
    from app.modules.privacy.models import PinReset

    row = db.get(PinReset, uuid.UUID(rid))
    assert row.code_hash.startswith("$2") and code not in row.code_hash
    assert owner.get(P).json()["reset"] == "approved"

    # a wrong code is refused and counted; the right one sets the new PIN at once
    r = owner.post(f"{P}/reset", json={"code": "00000000", "pin": "7777"})
    assert r.status_code == 403 and r.json()["error"]["code"] == "reset_code_wrong"
    assert owner.post(f"{P}/reset", json={"code": code, "pin": "77"}).status_code == 422
    st = owner.post(f"{P}/reset", json={"code": code, "pin": "7777"}).json()
    assert st["has_pin"] and st["reset"] is None and st["areas"]["ledger"] is True
    # the code works once
    assert owner.post(f"{P}/reset", json={"code": code, "pin": "8888"}).status_code == 422
    # the old PIN is gone, the new one opens
    assert owner.post(f"{P}/unlock", json={"pin": "4821"}).status_code == 403
    assert owner.post(f"{P}/unlock", json={"pin": "7777"}).status_code == 200

    # who asked, who approved, the reset: in the shop's audit log, without PIN or code
    h = _open(owner, "7777")
    log = _said(owner.get("/api/v1/audit?entity=privacy", headers=h).json())
    for a in ("reset_requested", "reset_approved", "reset_code_wrong", "reset_done"):
        assert a in log, a
    assert code not in log and "7777" not in log and "4821" not in log


def test_reset_rejected_and_code_expiry(client, owner, cat, db, monkeypatch):
    from app.modules.privacy.models import PinReset
    from tests.conftest import signup

    monkeypatch.setattr("app.core.config.settings.superuser_phones", SUPER, raising=False)
    admin = signup(client, phone=SUPER, shop_name="Provider")
    A_ = "/api/v1/admin/pin-resets"
    _lock(owner, ledger=True)

    owner.post(f"{P}/forgot")
    rid = admin.get(A_).json()[0]["id"]
    assert admin.post(f"{A_}/{rid}/reject").json()["code"] is None
    assert owner.get(P).json()["reset"] == "rejected"
    assert owner.post(f"{P}/reset", json={"code": "12345678", "pin": "7777"}).status_code == 422
    # the PIN is as it was
    assert owner.post(f"{P}/unlock", json={"pin": "4821"}).status_code == 200

    # asked again and approved, but the code's time runs out
    assert owner.post(f"{P}/forgot").json() == {"reset": "pending"}
    rid = admin.get(A_).json()[0]["id"]
    code = admin.post(f"{A_}/{rid}/approve").json()["code"]
    db.expire_all()
    row = db.get(PinReset, uuid.UUID(rid))
    row.code_expires_at = service.utcnow() - dt.timedelta(seconds=1)
    db.commit()
    assert owner.post(f"{P}/reset", json={"code": code, "pin": "7777"}).status_code == 422
    assert owner.get(P).json()["reset"] is None
    assert owner.post(f"{P}/unlock", json={"pin": "4821"}).status_code == 200


# ---- managers' logins under the lock too, when the owner says so (owner 2026-11-29) -----------


def test_managers_are_locked_only_when_the_owner_switches_it_on(client, owner, cat):
    cust, _dealer, _inv = _world(owner, cat)
    owner.post(
        "/api/v1/staff",
        json={
            "name": "Shop Manager",
            "phone": "03451119904",
            "password": "secret123",
            "role": "manager",
        },
    )
    owner.post(
        "/api/v1/staff",
        json={
            "name": "Counter Boy",
            "phone": "03451119905",
            "password": "secret123",
            "role": "salesman",
        },
    )
    man, sm = login(client, "03451119904"), login(client, "03451119905")
    khata = f"/api/v1/parties/{cust['id']}/khata"

    # the PIN as it was: the owner's login only
    _lock(owner, ledger=True, profit=True)
    assert owner.get(P).json()["managers"] is False
    assert man.get(P).json() == {"applies": False}
    assert man.get(khata).status_code == 200
    assert man.get("/api/v1/reports/dashboard").json()["profit_today"] is not None
    assert man.post(f"{P}/unlock", json={"pin": "4821"}).status_code == 403

    # switched on: the manager's login is locked like the owner's
    r = owner.put(f"{P}/areas", json={"pin": "4821", "managers": True})
    assert r.status_code == 200 and r.json()["managers"] is True
    assert r.json()["areas"]["ledger"] is True  # the areas are kept
    st = man.get(P).json()
    assert st["applies"] and st["locked"] and st["manage"] is False and "timeouts" not in st
    r = man.get(khata)
    assert r.status_code == 403 and r.json()["error"]["code"] == "locked"
    assert man.get("/api/v1/reports/dashboard").json()["profit_today"] is None
    me = man.get("/api/v1/me").json()["user"]
    assert "view_ledger" in me["locked"] and "view_cost" in me["caps"]
    # the PIN typed on the manager's login opens it, for that login
    assert man.post(f"{P}/unlock", json={"pin": "0000"}).status_code == 403
    h = {"X-Unlock": man.post(f"{P}/unlock", json={"pin": "4821"}).json()["token"]}
    assert man.get(khata, headers=h).status_code == 200
    assert owner.get(khata, headers=h).status_code == 403  # another user's unlock is not mine
    # a manager manages nothing of it
    assert man.put(f"{P}/areas", json={"pin": "4821", "managers": False}).status_code == 403
    assert man.put(f"{P}/pin", json={"pin": "1111", "current_pin": "4821"}).status_code == 403
    assert man.post(f"{P}/forgot").status_code == 403
    # a salesman is never the PIN's business
    assert sm.get(P).json() == {"applies": False}
    assert sm.get(khata).status_code == 200
    assert sm.post(f"{P}/unlock", json={"pin": "4821"}).status_code == 403

    # switched off again: the manager is as before; saving the areas alone keeps the choice
    owner.put(f"{P}/areas", json={"pin": "4821", "managers": True, "areas": {"ledger": True}})
    assert owner.put(f"{P}/areas", json={"pin": "4821", "timeout_min": 10}).json()["managers"]
    assert (
        owner.put(f"{P}/areas", json={"pin": "4821", "managers": False}).json()["managers"] is False
    )
    assert man.get(khata).status_code == 200
