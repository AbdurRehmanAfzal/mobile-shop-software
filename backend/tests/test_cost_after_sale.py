"""ADR-175: a cost typed wrongly is corrected also after the phone was sold. The sale's profit
follows (in the ledger and on the bill), what the customer was charged does not change, a deleted
sale takes the correction back, and a return puts the phone back at the corrected cost."""

from decimal import Decimal

from tests.test_old_stock_entries import _old
from tests.test_purchases import _dev, _party
from tests.test_returns_audit import _books, _cash, _khata, _profit, _sale_return

A, B, C = "490154203237518", "356938035643809", "352099001761481"


def _sell(owner, dev, price, **kw):
    r = owner.post(
        "/api/v1/sales", json={"devices": [{"device_id": dev, "price": price}], "paid": price, **kw}
    )
    assert r.status_code == 201, r.text
    return r.json()


def _acct(owner, key) -> Decimal:
    return _books(owner).get(key, Decimal(0))


def test_old_stock_cost_corrected_after_the_sale(owner, cat):
    d = _old(owner, cat, A, 8000)  # should have been 800
    inv = _sell(owner, d["id"], 9000)
    assert inv["profit"] == "1000.00" and _profit(owner) == 1000
    cash = _cash(owner)

    r = owner.post(
        f"/api/v1/devices/{d['id']}/opening-cost", json={"cost": 800, "reason": "one zero too many"}
    )
    assert r.status_code == 200, r.text
    assert r.json()["cost_price"] == "800.00" and r.json()["status"] == "sold"

    # the sale's profit is right on the bill and in the ledger; the customer's bill is untouched
    after = owner.get(f"/api/v1/sales/{inv['id']}").json()
    assert after["profit"] == "8200.00" and after["total"] == inv["total"]
    assert after["paid"] == inv["paid"] and after["lines"][0]["unit_price"] == "9000.00"
    assert _profit(owner) == 8200
    assert _acct(owner, "inventory") == 0  # the phone is gone: nothing of it is left in stock
    assert _cash(owner) == cash
    row = next(
        x
        for x in owner.get("/api/v1/devices/opening-stock/entries").json()["rows"]
        if x["device_id"] == d["id"]
    )
    assert row["state"] == "sold" and row["cost_now"] == "800.00" and row["can_fix_cost"]
    hist = owner.get(f"/api/v1/devices/{d['id']}/history").json()
    fix = next(e for e in hist if e["type"] == "corrected")
    assert fix["data"]["from"] == "8000.00" and fix["data"]["sale_no"] == inv["no"]

    # again, upwards this time
    r = owner.post(
        f"/api/v1/devices/{d['id']}/opening-cost", json={"cost": 1000, "reason": "it was 1,000"}
    )
    assert r.status_code == 200, r.text
    assert owner.get(f"/api/v1/sales/{inv['id']}").json()["profit"] == "8000.00"
    assert _profit(owner) == 8000 and _acct(owner, "inventory") == 0

    # the sale deleted afterwards: the phone is back in stock at the corrected cost, no profit left
    chk = owner.get(f"/api/v1/delete-check/sale/{inv['id']}").json()
    assert chk["blockers"] == [], chk
    r = owner.post(f"/api/v1/sales/{inv['id']}/void", json={"reason": "sale entered by mistake"})
    assert r.status_code == 200, r.text
    assert _acct(owner, "inventory") == 1000 and _profit(owner) == 0
    dev = owner.get(f"/api/v1/devices/{d['id']}").json()
    assert dev["status"] == "in_stock" and dev["cost_price"] == "1000.00"
    # and sold again at that cost
    assert _sell(owner, d["id"], 9000)["profit"] == "8000.00"


def test_purchase_cost_corrected_after_the_sale_and_a_return(owner, cat):
    dealer = _party(owner)
    p = owner.post(
        "/api/v1/purchases",
        json={
            "kind": "supplier",
            "party_id": dealer["id"],
            "devices": [{"device": _dev(cat, B), "cost": 40000, "asking_price": 45000}],
            "paid": 0,
        },
    ).json()
    dev = p["lines"][0]["device_id"]
    cust = _party(owner, name="Ahmed Khan", phone="03219876543", kinds=("customer",))
    inv = _sell(owner, dev, 45000, party_id=cust["id"])
    assert inv["profit"] == "5000.00" and _khata(owner, dealer) == -40000

    # the dealer's bill really was 42,000: he is owed 2,000 more, the sale earned 2,000 less
    r = owner.post(
        "/api/v1/purchases/cost",
        json={"device_id": dev, "cost": 42000, "reason": "bill says 42,000"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["total"] == "42000.00"
    assert _khata(owner, dealer) == -42000
    assert owner.get(f"/api/v1/sales/{inv['id']}").json()["profit"] == "3000.00"
    assert _profit(owner) == 3000 and _acct(owner, "inventory") == 0

    # the customer brings it back: it re-enters stock at the corrected cost, the margin is undone
    full = owner.get(f"/api/v1/sales/{inv['id']}").json()
    r = _sale_return(owner, full)
    assert r.status_code == 201, r.text
    assert _acct(owner, "inventory") == 42000
    assert owner.get(f"/api/v1/devices/{dev}").json()["cost_price"] == "42000.00"
    assert _profit(owner) == 0

    # back in the shop: corrected as before (no sale stands on it now)
    r = owner.post(
        "/api/v1/purchases/cost", json={"device_id": dev, "cost": 41000, "reason": "discount given"}
    )
    assert r.status_code == 200, r.text
    assert _acct(owner, "inventory") == 41000 and _khata(owner, dealer) == -41000


def test_a_unit_gone_another_way_is_still_refused(owner, cat):
    d = _old(owner, cat, C, 500)
    assert (
        owner.post(
            f"/api/v1/devices/{d['id']}/cancel-opening", json={"reason": "typed twice"}
        ).status_code
        == 200
    )
    r = owner.post(f"/api/v1/devices/{d['id']}/opening-cost", json={"cost": 600, "reason": "late"})
    assert r.status_code == 409
    assert _books(owner) is not None
