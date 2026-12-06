"""ADR-171: a customer's data in the provider's hands — the full copy as a file, clearing the
entries, removing a customer for ever, and the shops by city. Another customer's rows are never
touched, and nothing is removed before the copy lies on the server."""

import io
import json
import uuid
import zipfile

import pytest
from sqlalchemy import func, select

from app.db.base import Base
from app.modules.admin import shopdata
from app.modules.auth.models import Organisation, Shop, User
from tests.conftest import login, signup
from tests.test_plan_reminders import _admin
from tests.test_purchases import _dev, _party

ADM = "/api/v1/admin"
A, B, C = "490154203237518", "356938035643809", "356789104552375"


@pytest.fixture(autouse=True)
def _uploads(tmp_path, monkeypatch):
    monkeypatch.setattr("app.core.config.settings.upload_dir", str(tmp_path / "uploads"))


def _trade(actor, cat, imei, phone="03219876543"):
    """a dealer, a customer, a phone bought and sold on udhaar, a payment — a shop with entries"""
    dealer = _party(actor, phone=phone)
    r = actor.post(
        "/api/v1/purchases",
        json={
            "kind": "supplier",
            "party_id": dealer["id"],
            "devices": [{"device": _dev(cat, imei), "cost": 4000, "asking_price": 5000}],
            "paid": 1000,
        },
    )
    assert r.status_code == 201, r.text
    dev = r.json()["lines"][0]["device_id"]
    r = actor.post(
        "/api/v1/sales",
        json={"party_id": dealer["id"], "devices": [{"device_id": dev, "price": 5000}], "paid": 0},
    )
    assert r.status_code == 201, r.text
    return dealer


def _rows_of(db, shop_id: str) -> dict[str, int]:
    """rows of every table that carries this shop's id"""
    out = {}
    for t in Base.metadata.sorted_tables:
        if "shop_id" in t.c:
            n = db.scalar(
                select(func.count()).select_from(t).where(t.c.shop_id == uuid.UUID(shop_id))
            )
            if n:
                out[t.name] = n
    return out


def test_every_table_is_decided_about():
    """a new table must be put in KEPT or GLOBAL, or it is an entry a clear removes"""
    assert shopdata.unclassified() == []
    names = set(Base.metadata.tables)
    assert shopdata.KEPT <= names and shopdata.GLOBAL <= names
    going = {t.name for t in shopdata.entry_tables()}
    assert not going & shopdata.KEPT
    # a kept row may point at a row a clear removes only through a pointer that can be emptied
    for t in Base.metadata.sorted_tables:
        if t.name in shopdata.KEPT:
            for fk in t.foreign_keys:
                if fk.column.table.name in going:
                    assert fk.parent.nullable, (t.name, fk.parent.name)


def test_the_full_copy(client, owner, other_owner, cat, db, monkeypatch):
    admin = _admin(client, monkeypatch)
    _trade(owner, cat, A)
    _trade(other_owner, cat, B, phone="03331112222")
    assert owner.get(f"{ADM}/shops/{owner.shop_id}/backup").status_code == 403

    r = admin.get(f"{ADM}/shops/{owner.shop_id}/backup")
    assert r.status_code == 200, r.text
    assert r.headers["content-type"] == "application/zip"
    z = zipfile.ZipFile(io.BytesIO(r.content))
    names = set(z.namelist())
    assert {"manifest.json", "README.txt", "json/invoices.json", "excel/invoices.csv"} <= names
    man = json.loads(z.read("manifest.json"))
    assert man["shops"][0]["id"] == owner.shop_id
    assert man["rows"]["invoices"] == 1 and man["rows"]["purchases"] == 1
    assert man["rows"]["devices"] == 1 and man["rows"]["ledger_entries"] >= 4
    # only this customer's rows, and money as it is stored
    devices = json.loads(z.read("json/devices.json"))
    assert [d["imei1"] for d in devices] == [A]
    assert json.loads(z.read("json/invoices.json"))[0]["total"] in ("5000.00", "5000")
    sheet = z.read("excel/devices.csv").decode("utf-8-sig").splitlines()
    assert "imei1" in sheet[0].split(",") and len(sheet) == 2 and A in sheet[1]
    # no way of signing in is in the file
    users = json.loads(z.read("json/users.json"))
    assert users and all("password_hash" not in u and "pin_hash" not in u for u in users)
    assert not names & {"json/login_sessions.json", "json/login_keys.json"}
    assert "password_hash" not in z.read("excel/users.csv").decode("utf-8-sig")
    # nothing changed
    assert owner.get("/api/v1/reports/trial-balance").json()["balanced"] is True


def test_clear_the_entries_keeps_the_shop_and_its_logins(
    client, owner, other_owner, cat, db, monkeypatch, tmp_path
):
    admin = _admin(client, monkeypatch)
    owner.post(
        "/api/v1/staff",
        json={"name": "Sales", "phone": "03451112299", "password": "secret123", "role": "salesman"},
    )
    _trade(owner, cat, A)
    _trade(other_owner, cat, B, phone="03331112222")
    other_before = _rows_of(db, other_owner.shop_id)
    accounts = owner.get("/api/v1/ledger/accounts").json()
    # an uploaded file of the shop
    folder = tmp_path / "uploads" / owner.shop_id
    folder.mkdir(parents=True)
    (folder / "cnic-abc.jpg").write_bytes(b"photo")

    pre = admin.get(f"{ADM}/shops/{owner.shop_id}/data").json()
    assert pre["can_clear"] is True and pre["can_erase"] is False and pre["in_bin"] is False
    assert pre["entries"]["invoices"] == 1 and pre["entries_total"] >= 8
    assert "users" not in pre["entries"] and pre["everything"]["users"] == 2

    url = f"{ADM}/shops/{owner.shop_id}/clear"
    assert owner.post(url, json={"confirm_name": "x", "reason": "x"}).status_code == 403
    bad = admin.post(url, json={"confirm_name": "Wrong Name", "reason": "test data"})
    assert bad.json()["error"]["code"] == "confirm_name"
    name = admin.get(f"{ADM}/shops").json()
    name = next(s["name"] for s in name if s["id"] == owner.shop_id)
    assert (
        admin.post(url, json={"confirm_name": name, "reason": " "}).json()["error"]["code"]
        == "reason_required"
    )
    assert _rows_of(db, owner.shop_id)["invoices"] == 1  # a refusal removed nothing

    r = admin.post(url, json={"confirm_name": name.upper(), "reason": "test entries, starts again"})
    assert r.status_code == 200, r.text
    w = r.json()
    assert w["kind"] == "cleared" and w["rows"]["invoices"] == 1 and w["rows"]["devices"] == 1
    assert w["total_rows"] == pre["entries_total"] and w["files_moved"] == 1
    db.expire_all()

    # the entries are gone, the shop is as on its first day
    left = _rows_of(db, owner.shop_id)
    assert not set(left) & {t.name for t in shopdata.entry_tables()}
    assert owner.get("/api/v1/parties").json() in ([], {"items": [], "total": 0}) or not (
        owner.get("/api/v1/parties").json()
    )
    assert owner.get("/api/v1/reports/trial-balance").json()["balanced"] is True
    after = owner.get("/api/v1/ledger/accounts").json()
    assert [a["id"] for a in after] == [a["id"] for a in accounts]
    assert {a["balance"] for a in after} <= {"0.00", "0"}
    assert db.get(Shop, uuid.UUID(owner.shop_id)).next_invoice_no == 1
    # both logins still work, and a new bill can be made
    assert login(client, "03451112299").get("/api/v1/parties").status_code == 200
    _trade(owner, cat, C)
    assert owner.get("/api/v1/reports/trial-balance").json()["balanced"] is True

    # the other customer has every row it had
    assert _rows_of(db, other_owner.shop_id) == other_before
    assert other_owner.get("/api/v1/reports/trial-balance").json()["balanced"] is True

    # the copy taken first: listed, downloadable, and it holds the bill that is gone
    rows = admin.get(f"{ADM}/wipes").json()
    assert [x["id"] for x in rows] == [w["id"]] and rows[0][
        "reason"
    ] == "test entries, starts again"
    assert owner.get(f"{ADM}/wipes").status_code == 403
    c = admin.get(f"{ADM}/wipes/{w['id']}/copy")
    assert c.status_code == 200
    z = zipfile.ZipFile(io.BytesIO(c.content))
    assert len(json.loads(z.read("json/invoices.json"))) == 1
    assert [d["imei1"] for d in json.loads(z.read("json/devices.json"))] == [A]
    # the photo lies beside the copy, not in the shop's folder
    assert not (folder / "cnic-abc.jpg").exists()
    moved = tmp_path / "uploads" / "_provider" / "wipes" / w["id"] / "files" / owner.shop_id
    assert (moved / "cnic-abc.jpg").read_bytes() == b"photo"
    # the copy is not reachable as a shop's file
    assert owner.get(f"/api/v1/files/_provider/wipes/{w['id']}.zip").status_code in (403, 404)


def test_remove_for_ever_only_from_the_bin(client, owner, other_owner, cat, db, monkeypatch):
    admin = _admin(client, monkeypatch)
    _trade(owner, cat, A)
    _trade(other_owner, cat, B, phone="03331112222")
    other_before = _rows_of(db, other_owner.shop_id)
    name = next(s["name"] for s in admin.get(f"{ADM}/shops").json() if s["id"] == owner.shop_id)
    org_id = db.get(Shop, uuid.UUID(owner.shop_id)).organisation_id
    body = {"confirm_name": name, "reason": "asked to be removed"}
    url = f"{ADM}/shops/{owner.shop_id}/erase"

    assert admin.post(url, json=body).json()["error"]["code"] == "not_in_bin"
    assert admin.post(f"{ADM}/shops/{owner.shop_id}/delete", json=body).status_code == 200
    assert admin.get(f"{ADM}/shops/{owner.shop_id}/data").json()["can_erase"] is True

    r = admin.post(url, json=body)
    assert r.status_code == 200, r.text
    w = r.json()
    assert w["kind"] == "erased" and w["rows"]["users"] == 1 and w["rows"]["organisations"] == 1
    assert w["owner_phone"] == "03001234567"
    db.expire_all()

    assert db.get(Organisation, org_id) is None
    assert db.get(Shop, uuid.UUID(owner.shop_id)) is None
    assert db.scalar(select(func.count()).select_from(User).where(User.phone == "03001234567")) == 0
    assert _rows_of(db, owner.shop_id) == {}
    assert admin.get(f"{ADM}/shops/{owner.shop_id}/data").status_code == 404
    assert all(s["id"] != owner.shop_id for s in admin.get(f"{ADM}/shops?deleted=true").json())
    # the number is free again
    assert signup(client, phone="03001234567", shop_name="Again").shop_id != owner.shop_id

    # the other customer and the provider are whole
    assert _rows_of(db, other_owner.shop_id) == other_before
    assert other_owner.get("/api/v1/reports/trial-balance").json()["balanced"] is True
    c = admin.get(f"{ADM}/wipes/{w['id']}/copy")
    assert len(json.loads(zipfile.ZipFile(io.BytesIO(c.content)).read("json/users.json"))) == 1


def test_never_the_providers_own_shop(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    pre = admin.get(f"{ADM}/shops/{admin.shop_id}/data").json()
    assert pre["can_clear"] is False and pre["can_erase"] is False
    r = admin.post(
        f"{ADM}/shops/{admin.shop_id}/clear", json={"confirm_name": "OOP Admin", "reason": "no"}
    )
    assert r.json()["error"]["code"] == "own_shop"
    assert admin.get(f"{ADM}/wipes").json() == []


def test_nothing_goes_without_the_copy(client, owner, cat, db, monkeypatch):
    admin = _admin(client, monkeypatch)
    _trade(owner, cat, A)
    name = next(s["name"] for s in admin.get(f"{ADM}/shops").json() if s["id"] == owner.shop_id)

    def broken(self, data):
        raise OSError("disk full")

    monkeypatch.setattr("pathlib.Path.write_bytes", broken)
    with pytest.raises(OSError):
        admin.post(
            f"{ADM}/shops/{owner.shop_id}/clear", json={"confirm_name": name, "reason": "test"}
        )
    monkeypatch.undo()
    db.expire_all()
    assert _rows_of(db, owner.shop_id)["invoices"] == 1


def test_shops_by_city(client, owner, other_owner, db, monkeypatch):
    admin = _admin(client, monkeypatch)
    for actor, city in ((owner, " lahore "), (other_owner, "Lahore"), (admin, None)):
        db.get(Shop, uuid.UUID(actor.shop_id)).city = city
    db.commit()
    third = signup(client, phone="03451110000", shop_name="Karachi Shop")
    db.get(Shop, uuid.UUID(third.shop_id)).city = "Karachi"
    db.commit()
    assert owner.get(f"{ADM}/cities").status_code == 403

    rows = admin.get(f"{ADM}/cities").json()
    assert [(c["key"], c["shops"], c["customers"]) for c in rows] == [
        ("lahore", 2, 2),
        ("karachi", 1, 1),
        ("", 1, 1),
    ]
    assert rows[0]["city"] in ("lahore", "Lahore") and rows[2]["city"] is None
    by = {s["id"]: s["city_key"] for s in admin.get(f"{ADM}/shops").json()}
    assert by[owner.shop_id] == by[other_owner.shop_id] == "lahore" and by[admin.shop_id] == ""

    # a frozen customer is counted and marked, one in the bin is not counted
    admin.post(f"{ADM}/shops/{owner.shop_id}/freeze", json={})
    admin.post(
        f"{ADM}/shops/{third.shop_id}/delete", json={"confirm_name": "Karachi Shop", "reason": None}
    )
    rows = admin.get(f"{ADM}/cities").json()
    assert [(c["key"], c["shops"], c["frozen"]) for c in rows] == [("lahore", 2, 1), ("", 1, 0)]
