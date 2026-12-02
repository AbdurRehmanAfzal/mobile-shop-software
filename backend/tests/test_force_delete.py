"""ADR-165: delete with everything that stands in the way — the demo customer and demo dealer a
shopkeeper wanted gone. Each entry is undone by its own delete (reversed, kept as Deleted), all in
one transaction; the preview writes nothing; only the owner may."""

from decimal import Decimal

from tests.conftest import login
from tests.test_purchases import _dev, _party

A, B, C = "490154203237518", "356938035643809", "356789104552375"
F = "/api/v1/delete-check/force"


def _bal(owner, party) -> Decimal:
    return Decimal(owner.get(f"/api/v1/parties/{party['id']}").json()["balance"])


def _cash(owner) -> Decimal:
    return Decimal(owner.get("/api/v1/ledger/accounts").json()[0]["balance"])


def _demo(owner, cat):
    """a demo dealer and a demo customer: bought two phones part paid, paid the dealer more,
    sold one on udhaar, the customer paid some"""
    dealer = _party(owner, name="Demo Dealer", phone="03005550001")
    cust = _party(owner, name="Demo Customer", phone="03005550002", kinds=("customer",))
    pur = owner.post(
        "/api/v1/purchases",
        json={
            "kind": "supplier",
            "party_id": dealer["id"],
            "devices": [
                {"device": _dev(cat, A), "cost": 4000, "asking_price": 5000},
                {"device": _dev(cat, B), "cost": 4000, "asking_price": 5000},
            ],
            "paid": 2000,
        },
    ).json()
    r = owner.post(
        "/api/v1/payments", json={"party_id": dealer["id"], "direction": "out", "amount": 3000}
    )
    assert r.status_code == 201, r.text
    a = pur["lines"][0]["device_id"]
    inv = owner.post(
        "/api/v1/sales",
        json={"party_id": cust["id"], "devices": [{"device_id": a, "price": 5000}], "paid": 1000},
    ).json()
    r = owner.post(
        "/api/v1/payments", json={"party_id": cust["id"], "direction": "in", "amount": 1500}
    )
    assert r.status_code == 201, r.text
    return dealer, cust, pur, inv


def test_a_sale_is_deleted_with_the_payment_that_stood_in_the_way(owner, cat):
    _dealer, cust, _pur, inv = _demo(owner, cat)
    cash = _cash(owner)
    # the ordinary delete is refused: money was received against the bill later
    r = owner.post(f"/api/v1/sales/{inv['id']}/void", json={"reason": "demo entry"})
    assert r.status_code == 409
    # the preview lists what would go, and writes nothing
    pv = owner.post(f"{F}/sale/{inv['id']}/preview").json()
    assert pv["ok"] and [s["kind"] for s in pv["steps"]] == ["payment", "sale"]
    assert pv["steps"][0]["amount"] == "1500.00" and pv["steps"][1]["no"] == inv["no"]
    assert _cash(owner) == cash and _bal(owner, cust) == 2500
    assert owner.get(f"/api/v1/sales/{inv['id']}").json()["status"] != "void"
    # a reason is asked for
    assert owner.post(f"{F}/sale/{inv['id']}", json={"reason": ""}).status_code == 422
    out = owner.post(f"{F}/sale/{inv['id']}", json={"reason": "demo entries"})
    assert out.status_code == 200, out.text
    assert out.json()["ok"] and len(out.json()["steps"]) == 2
    # the bill and the payment are Deleted, not gone; the money and the khata are as before
    assert owner.get(f"/api/v1/sales/{inv['id']}").json()["status"] == "void"
    assert _bal(owner, cust) == 0
    assert _cash(owner) == cash - 1500 - 1000  # what he had paid is out of the galla again
    dev = owner.get(f"/api/v1/devices/imei/{A}").json()["device"]
    assert dev["status"] == "in_stock"
    assert owner.get("/api/v1/reports/trial-balance").json()["balanced"] is True


def test_a_purchase_is_deleted_with_the_sale_made_from_it(owner, cat):
    dealer, cust, pur, inv = _demo(owner, cat)
    pv = owner.post(f"{F}/purchase/{pur['id']}/preview").json()
    assert pv["ok"], pv
    kinds = [s["kind"] for s in pv["steps"]]
    # the customer's payment and his bill go first, then what was paid to the dealer, then the bill
    assert kinds == ["payment", "sale", "payment", "purchase"], kinds
    assert {s["party_name"] for s in pv["steps"]} == {"Demo Dealer", "Demo Customer"}
    out = owner.post(f"{F}/purchase/{pur['id']}", json={"reason": "demo entries"}).json()
    assert out["ok"] and len(out["steps"]) == 4
    assert owner.get(f"/api/v1/purchases/{pur['id']}").json()["status"] == "voided"
    assert owner.get(f"/api/v1/sales/{inv['id']}").json()["status"] == "void"
    assert _bal(owner, dealer) == 0 and _bal(owner, cust) == 0
    assert _cash(owner) == 0  # every rupee that moved for them is reversed
    # the phones are out of the shop, as after any deleted purchase
    for imei in (A, B):
        got = owner.get(f"/api/v1/devices/imei/{imei}").json()["device"]
        assert got["status"] == "returned_to_supplier", got["status"]
    assert owner.get("/api/v1/reports/trial-balance").json()["balanced"] is True


def test_a_person_is_deleted_with_every_entry_of_theirs(owner, cat):
    dealer, cust, pur, inv = _demo(owner, cat)
    # the ordinary delete of a person with a balance is refused
    assert owner.delete(f"/api/v1/parties/{cust['id']}").status_code == 409
    pv = owner.post(f"{F}/party/{cust['id']}/preview").json()
    assert pv["ok"] and [s["kind"] for s in pv["steps"]] == ["payment", "sale", "party"]
    out = owner.post(f"{F}/party/{cust['id']}", json={"reason": "demo customer"}).json()
    assert out["ok"], out
    assert owner.get(f"/api/v1/sales/{inv['id']}").json()["status"] == "void"
    people = [p["name"] for p in owner.get("/api/v1/parties").json()]
    assert "Demo Customer" not in people and "Demo Dealer" in people
    # the dealer: his bill, the money paid to him, and the phones go; he is archived
    out = owner.post(f"{F}/party/{dealer['id']}", json={"reason": "demo dealer"}).json()
    assert out["ok"], out
    assert [s["kind"] for s in out["steps"]] == ["payment", "purchase", "party"]
    assert owner.get(f"/api/v1/purchases/{pur['id']}").json()["status"] == "voided"
    assert _cash(owner) == 0
    assert "Demo Dealer" not in [p["name"] for p in owner.get("/api/v1/parties").json()]
    assert owner.get("/api/v1/reports/trial-balance").json()["balanced"] is True
    # it is in the shop's audit log, with what was undone
    log = owner.get("/api/v1/audit?entity=party").text
    assert "force_delete" in log and "demo dealer" in log


def test_what_cannot_be_undone_stops_it_and_nothing_changes(client, owner, other_owner, cat):
    _dealer, cust, pur, inv = _demo(owner, cat)
    # a repair already given back to this customer cannot be undone by a delete
    job = owner.post(
        "/api/v1/repairs",
        json={"party_id": cust["id"], "device_desc": "Samsung A54", "fault_codes": ["screen"]},
    ).json()
    owner.patch(f"/api/v1/repairs/{job['id']}", json={"labour": 500})
    owner.post(f"/api/v1/repairs/{job['id']}/status", json={"status": "in_progress"})
    owner.post(f"/api/v1/repairs/{job['id']}/status", json={"status": "repaired"})
    assert owner.post(f"/api/v1/repairs/{job['id']}/deliver", json={"paid": 500}).status_code == 200
    bal, cash = _bal(owner, cust), _cash(owner)
    out = owner.post(f"{F}/party/{cust['id']}", json={"reason": "demo customer"}).json()
    assert out["ok"] is False and out["blockers"][0]["code"] == "repair_given_back"
    # all or nothing: his bill and his payment are untouched
    assert owner.get(f"/api/v1/sales/{inv['id']}").json()["status"] != "void"
    assert _bal(owner, cust) == bal and _cash(owner) == cash
    # only the owner; and never another shop's entries
    owner.post(
        "/api/v1/staff",
        json={"name": "Bilal", "phone": "03211112222", "password": "secret123", "role": "manager"},
    )
    mgr = login(client, "03211112222")
    assert mgr.post(f"{F}/sale/{inv['id']}/preview").status_code == 403
    assert mgr.post(f"{F}/sale/{inv['id']}", json={"reason": "demo"}).status_code == 403
    assert other_owner.post(f"{F}/sale/{inv['id']}/preview").status_code == 404
    assert other_owner.post(f"{F}/purchase/{pur['id']}", json={"reason": "demo"}).status_code == 404
