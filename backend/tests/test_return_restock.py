"""Shopkeepers 2026-12-31 (ADR-215): a phone bought for 500,000 and sold for 515,000 comes back
with a cut of 25,000 (490,000 to the khata). The return asks which cost the phone keeps: the old
500,000, or 490,000 — what came back less the cut. The preview tells both ways from the same
helper the posting uses; the chosen way moves the books, the phone's cost and its next sale's
profit; undoing the return puts the old cost back."""

from decimal import Decimal

from tests.test_returns_audit import (
    A,
    _books,
    _buy,
    _customer,
    _device,
    _khata,
    _profit,
    _sell,
    _stock_at_cost,
    _supplier,
)


def _setup(owner, cat):
    sup, cust = _supplier(owner), _customer(owner)
    dev = _buy(owner, cat, sup, [A], cost=500000)["lines"][0]["device_id"]
    inv = _sell(owner, cust, [dev], price=515000)
    body = {
        "invoice_id": inv["id"],
        "line_ids": [inv["lines"][0]["id"]],
        "settlement": "income",
        "refund_amount": 0,
        "kept_amount": 25000,
    }
    return cust, dev, inv, body


def test_the_preview_tells_both_ways_and_the_chosen_one_is_posted(owner, cat):
    cust, dev, inv, body = _setup(owner, cat)
    pv = owner.post("/api/v1/returns/sale/preview", json=body).json()
    ways = pv["cost_ways"]
    assert ways["chosen"] == "old"
    assert ways["old"] == {
        "cost": "500000.00",
        "lowered": "0.00",
        "profit": "10000.00",
        "profit_left": "25000.00",
    }
    assert ways["after_cut"] == {
        "cost": "490000.00",
        "lowered": "10000.00",
        "profit": "0.00",
        "profit_left": "15000.00",
    }
    assert ways["phones"][0]["cost_after"] == "490000.00"
    assert pv["profit"] == "10000.00" and pv["profit_left"] == "25000.00"

    # the shop keeps the cost after the cut: the preview's run says what the posting does
    body = {**body, "restock": "after_cut"}
    pv = owner.post("/api/v1/returns/sale/preview", json=body).json()
    assert pv["profit"] == "0.00" and pv["profit_left"] == "15000.00"
    assert pv["margin_back"] == "-15000.00" and pv["cost_lowered"] == "10000.00"
    assert pv["stock_value"] == "490000.00"
    profit, stock = _profit(owner), _stock_at_cost(owner)
    r = owner.post("/api/v1/returns/sale", json={**body, "preview_token": pv["token"]})
    assert r.status_code == 201, r.text
    assert _profit(owner) - profit == Decimal(pv["profit"]) == 0
    assert _stock_at_cost(owner) - stock == Decimal("490000")
    assert _device(owner, dev)["cost_price"] == "490000.00"
    assert _khata(owner, cust) == Decimal("-490000")  # the shop owes him 490,000
    _books(owner)  # still balanced

    # the report: the drop counted, the profit now 15,000, the phone's cost after
    row = owner.get("/api/v1/returns/report").json()["sale"]["rows"][0]
    assert row["cost_lowered"] == "10000.00" and Decimal(row["net"]) == 0
    assert row["profit_left"] == "15000.00"
    assert row["items"][0]["cost_after"] == "490000.00"
    lst = owner.get("/api/v1/returns/ledger", params={"side": "sale"}).json()["totals"]
    assert lst["cost_lowered"] == "10000.00" and lst["profit_left"] == "15000.00"

    # sold again for 495,000: its profit is 5,000 (from 490,000), not a loss of 5,000
    again = _sell(owner, cust, [dev], price=495000)
    assert again["lines"][0]["cost"] == "490000.00"


def test_undoing_the_return_puts_the_old_cost_back(owner, cat):
    _, dev, _, body = _setup(owner, cat)
    profit, stock = _profit(owner), _stock_at_cost(owner)
    r = owner.post("/api/v1/returns/sale", json={**body, "restock": "after_cut"})
    assert r.status_code == 201, r.text
    u = owner.post(f"/api/v1/returns/{r.json()['id']}/void", json={"reason": "wrong one"})
    assert u.status_code == 200, u.text
    d = _device(owner, dev)
    assert d["status"] == "sold" and d["cost_price"] == "500000.00"
    assert _profit(owner) == profit and _stock_at_cost(owner) == stock


def test_a_small_cut_never_raises_the_cost(owner, cat):
    _, dev, _, body = _setup(owner, cat)
    body = {**body, "kept_amount": 5000}  # 515,000 − 5,000 = 510,000: more than its cost
    pv = owner.post("/api/v1/returns/sale/preview", json={**body, "restock": "after_cut"}).json()
    assert "cost_ways" not in pv and pv["cost_lowered"] == "0.00"
    r = owner.post("/api/v1/returns/sale", json={**body, "restock": "after_cut"})
    assert r.status_code == 201, r.text
    assert _device(owner, dev)["cost_price"] == "500000.00"


def test_the_old_cost_stays_the_default(owner, cat):
    _, dev, _, body = _setup(owner, cat)
    profit = _profit(owner)
    r = owner.post("/api/v1/returns/sale", json=body)
    assert r.status_code == 201, r.text
    assert _device(owner, dev)["cost_price"] == "500000.00"
    assert _profit(owner) - profit == Decimal("10000")
