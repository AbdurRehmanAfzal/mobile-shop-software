"""Shopkeepers 2026-12-18 (ADR-189): a faulty phone does what a good one does — amanat, to a customer
to look at, a hold for a customer, a move to a branch, a sale — and when it comes back into the
shop it is faulty again, with its faults; a phone that was good comes back as good stock."""

from tests.test_branch_transfers import _branch
from tests.test_devices import _stock
from tests.test_faulty import _faulty
from tests.test_purchases import _party
from tests.test_reports_owner import A, B


def _dev(owner, device_id, shop_id=None):
    return owner.get(f"/api/v1/devices/{device_id}", shop_id=shop_id).json()


def _ok(r, code=201):
    assert r.status_code == code, r.text
    return r.json()


def test_amanat_of_a_faulty_phone_comes_back_faulty(owner, cat):
    d = _stock(owner, cat, imei=A, condition="box_pack", cost_price=500, asking_price=1000)
    good = _stock(owner, cat, imei=B, condition="box_pack", cost_price=500, asking_price=1000)
    shop = _party(owner, name="Bilal Mobiles", phone="03001111111", kinds=("shop",))
    _faulty(owner, d["id"], ["camera", "lcd"])

    loan = _ok(owner.post("/api/v1/loans", json={"device_id": d["id"], "party_id": shop["id"]}))
    out = _dev(owner, d["id"])
    assert out["status"] == "on_loan" and out["faults"] == ["camera", "lcd"]
    _ok(owner.post(f"/api/v1/loans/{loan['id']}/return", json={}), 200)
    back = _dev(owner, d["id"])
    assert back["status"] == "faulty" and back["faults"] == ["camera", "lcd"]

    # lent again and the entry deleted: faulty as before
    loan = _ok(owner.post("/api/v1/loans", json={"device_id": d["id"], "party_id": shop["id"]}))
    _ok(owner.post(f"/api/v1/loans/{loan['id']}/cancel", json={"reason": "wrong shop"}), 200)
    assert _dev(owner, d["id"])["status"] == "faulty"

    # a good phone on amanat comes back as good stock
    loan = _ok(owner.post("/api/v1/loans", json={"device_id": good["id"], "party_id": shop["id"]}))
    _ok(owner.post(f"/api/v1/loans/{loan['id']}/return", json={}), 200)
    assert _dev(owner, good["id"])["status"] == "in_stock"


def test_faulty_phone_shown_to_a_customer_and_held(owner, cat):
    d = _stock(owner, cat, imei=A, condition="box_pack", cost_price=500, asking_price=1000)
    ali = _party(owner, name="Ali", phone="03211111111", kinds=("customer",))
    _faulty(owner, d["id"], ["battery"])

    ev = f"/api/v1/devices/{d['id']}/events"
    _ok(owner.post(ev, json={"type": "approval_out", "party_id": ali["id"]}))
    assert _dev(owner, d["id"])["status"] == "with_customer_for_approval"
    _ok(owner.post(ev, json={"type": "approval_returned"}))
    assert _dev(owner, d["id"])["status"] == "faulty"

    # held for a customer, in the list of held phones, then sold to them as faulty
    _ok(owner.post(f"/api/v1/devices/{d['id']}/reserve", json={"party_id": ali["id"]}), 200)
    held = [x["id"] for x in owner.get("/api/v1/devices?reserved=true").json()]
    assert d["id"] in held
    sale = _ok(
        owner.post(
            "/api/v1/sales",
            json={
                "party_id": ali["id"],
                "devices": [{"device_id": d["id"], "price": 700}],
                "paid": 700,
            },
        )
    )
    assert (
        "Sold as faulty: Battery" in owner.get(f"/api/v1/sales/{sale['id']}/receipt?lang=en").text
    )
    # the sale deleted: the phone is back on the shelf as faulty, not as good stock
    _ok(owner.post(f"/api/v1/sales/{sale['id']}/void", json={"reason": "typed twice"}), 200)
    back = _dev(owner, d["id"])
    assert back["status"] == "faulty" and back["faults"] == ["battery"]


def test_faulty_phone_repaired_then_lent_is_good_stock(owner, cat):
    """the faults are cleared by the shop → it leaves good and comes back good"""
    d = _stock(owner, cat, imei=A, condition="box_pack", cost_price=500, asking_price=1000)
    shop = _party(owner, name="Bilal Mobiles", phone="03001111111", kinds=("shop",))
    _faulty(owner, d["id"], ["mic"])
    _ok(owner.post(f"/api/v1/devices/{d['id']}/events", json={"type": "faulty_cleared"}))
    loan = _ok(owner.post("/api/v1/loans", json={"device_id": d["id"], "party_id": shop["id"]}))
    _ok(owner.post(f"/api/v1/loans/{loan['id']}/return", json={}), 200)
    assert _dev(owner, d["id"])["status"] == "in_stock"


def test_faulty_phone_moves_to_a_branch_as_faulty(client, owner, cat):
    home = owner.shop_id
    d = _stock(owner, cat, imei=A, condition="box_pack", cost_price=500, asking_price=1000)
    two = _branch(owner)
    _faulty(owner, d["id"], ["speaker"])
    t = _ok(owner.post("/api/v1/transfers", json={"to_shop_id": two, "devices": [d["id"]]}))
    assert _dev(owner, d["id"])["status"] == "transferred"
    lines = owner.get(f"/api/v1/transfers/{t['id']}", shop_id=two).json()["lines"]
    there = next(ln for ln in lines if ln["kind"] == "device")["device_id"]
    got = _dev(owner, there, shop_id=two)
    assert got["status"] == "faulty" and got["faults"] == ["speaker"]
    # sent back home: the old row is faulty again
    _ok(owner.post("/api/v1/transfers", shop_id=two, json={"to_shop_id": home, "devices": [there]}))
    assert _dev(owner, d["id"])["status"] == "faulty"
    assert owner.get("/api/v1/reports/trial-balance").json()["balanced"] is True
