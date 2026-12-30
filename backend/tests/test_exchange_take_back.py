"""The shop's own phone handed in on an exchange (owner 2026-12-30, ADR-213): it is not bought
again — it comes back as a return of its bill line (the sale's profit undone, back in stock at its
cost) less the shop's cut, and what it frees on the old bill pays the new phone's bill. The same
the other way: a phone bought from a dealer can go back to him on a new purchase from him."""

from decimal import Decimal

from tests.test_returns_audit import (
    A,
    B,
    C,
    _books,
    _buy,
    _customer,
    _device,
    _khata,
    _profit,
    _sell,
    _supplier,
)

X = "/api/v1/exchanges"


def _own(owner, cust):
    r = owner.get("/api/v1/returns/candidates", params={"mode": "sale", "party_id": cust["id"]})
    assert r.status_code == 200, r.text
    return r.json()


def test_the_customer_hands_back_a_phone_bought_here_part_on_udhaar(owner, cat):
    sup, cust = _supplier(owner), _customer(owner)
    d1 = _buy(owner, cat, sup, [A], cost=40000)["lines"][0]["device_id"]
    d2 = _buy(owner, cat, sup, [B], cost=52000)["lines"][0]["device_id"]
    old = _sell(owner, cust, [d1], price=50000, paid=30000)  # 20,000 still owed on it
    assert _khata(owner, cust) == 20000 and _profit(owner) == 10000

    # the exchange sees it as his own phone, with what he paid, still owes, the cost and profit
    own = _own(owner, cust)
    assert len(own) == 1 and own[0]["device_id"] == d1
    assert Decimal(own[0]["bill_due"]) == 20000 and Decimal(own[0]["cost"]) == 40000
    assert Decimal(own[0]["profit"]) == 10000

    r = owner.post(
        X,
        json={
            "party_id": cust["id"],
            "take_back": [{"invoice_id": old["id"], "line_id": old["lines"][0]["id"], "cut": 5000}],
            "devices": [{"device_id": d2, "price": 60000}],
            "paid": 0,
        },
    )
    assert r.status_code == 201, r.text
    ex = r.json()
    assert ex["purchase_id"] is None and len(ex["returns"]) == 1
    assert Decimal(ex["returns"][0]["cut"]) == 5000
    # 50,000 back less the 5,000 cut = 45,000: clears the 20,000 owed, 25,000 pays the new bill
    assert _khata(owner, cust) == 35000
    new = owner.get(f"/api/v1/sales/{ex['invoice_id']}").json()
    assert Decimal(new["paid"]) == 25000 and Decimal(new["total"]) - Decimal(new["paid"]) == 35000
    # the first phone back in stock at its cost; its 10,000 profit undone; the cut and the new
    # phone's 8,000 are the day's profit
    d = _device(owner, d1)
    assert d["status"] == "in_stock" and Decimal(d["cost_price"]) == 40000
    assert _profit(owner) == 5000 + 8000
    assert _books(owner)["inventory"] == 40000
    assert _own(owner, cust)[0]["device_id"] == d2  # only the new phone is his now

    # deleting the exchange puts everything back as it was
    v = owner.post(f"{X}/{ex['id']}/void", json={"reason": "typed by mistake"})
    assert v.status_code == 200, v.text
    assert _khata(owner, cust) == 20000 and _profit(owner) == 10000
    assert _device(owner, d1)["status"] == "sold" and _device(owner, d2)["status"] == "in_stock"
    back = owner.get(f"/api/v1/sales/{old['id']}").json()
    assert Decimal(back["paid"]) == 30000 and back["status"] != "returned"


def test_the_shop_hands_back_what_is_left_and_a_phone_not_from_here_still_works(owner, cat):
    sup, cust = _supplier(owner), _customer(owner)
    d1 = _buy(owner, cat, sup, [A], cost=40000)["lines"][0]["device_id"]
    d2 = _buy(owner, cat, sup, [B], cost=25000)["lines"][0]["device_id"]
    old = _sell(owner, cust, [d1], price=50000)  # fully paid
    cash0 = Decimal(owner.get("/api/v1/ledger/accounts").json()[0]["balance"])
    # back for 48,000 (cut 2,000), new phone 30,000: 18,000 left, handed back now
    r = owner.post(
        X,
        json={
            "party_id": cust["id"],
            "take_back": [{"invoice_id": old["id"], "line_id": old["lines"][0]["id"], "cut": 2000}],
            "devices": [{"device_id": d2, "price": 30000}],
            "paid": 0,
            "refund": 18000,
        },
    )
    assert r.status_code == 201, r.text
    assert _khata(owner, cust) == 0
    cash1 = Decimal(owner.get("/api/v1/ledger/accounts").json()[0]["balance"])
    assert cash0 - cash1 == 18000
    new = owner.get(f"/api/v1/sales/{r.json()['invoice_id']}").json()
    assert new["status"] == "paid"
    # handing back more than is left is refused, and nothing is saved
    d3 = _buy(owner, cat, sup, [C], cost=20000)["lines"][0]["device_id"]
    again = owner.post(
        X,
        json={
            "party_id": cust["id"],
            "take_back": [
                {"invoice_id": r.json()["invoice_id"], "line_id": new["lines"][0]["id"], "cut": 0}
            ],
            "devices": [{"device_id": d3, "price": 25000}],
            "refund": 9000,
        },
    )
    assert again.status_code == 422 and again.json()["error"]["code"] == "refund_exceeds"
    assert _device(owner, d3)["status"] == "in_stock"


def test_a_phone_sold_to_someone_else_is_not_taken_back_as_his(owner, cat):
    sup, ali = _supplier(owner), _customer(owner)
    bilal = _customer(owner, "Bilal", "03215550000")
    d1, d2 = (ln["device_id"] for ln in _buy(owner, cat, sup, [A, B], cost=40000)["lines"])
    old = _sell(owner, ali, [d1], price=50000)
    r = owner.post(
        X,
        json={
            "party_id": bilal["id"],
            "take_back": [{"invoice_id": old["id"], "line_id": old["lines"][0]["id"]}],
            "devices": [{"device_id": d2, "price": 60000}],
        },
    )
    assert r.status_code == 422 and r.json()["error"]["code"] == "take_back_other_customer"
    nothing = owner.post(
        X, json={"party_id": bilal["id"], "devices": [{"device_id": d2, "price": 1}]}
    )
    assert nothing.status_code == 422


def test_a_dealers_phone_goes_back_to_him_on_a_new_purchase(owner, cat):
    sup = _supplier(owner)
    first = _buy(owner, cat, sup, [A], cost=40000, paid=0)  # the shop owes him 40,000
    left = owner.get(
        "/api/v1/returns/candidates", params={"mode": "purchase", "party_id": sup["id"]}
    ).json()
    assert [x["device_id"] for x in left] == [first["lines"][0]["device_id"]]
    from tests.test_purchases import _dev

    r = owner.post(
        "/api/v1/purchases",
        json={
            "kind": "supplier",
            "party_id": sup["id"],
            "devices": [{"device": _dev(cat, B), "cost": 50000, "asking_price": 55000}],
            "paid": 0,
            "give_back": [
                {"purchase_id": first["id"], "line_id": first["lines"][0]["id"], "cut": 3000}
            ],
        },
    )
    assert r.status_code == 201, r.text
    # 40,000 + 50,000 owed, less the first phone back for 37,000 (his 3,000 cut is the shop's loss)
    assert _khata(owner, sup) == -53000
    assert _device(owner, first["lines"][0]["device_id"])["status"] == "returned_to_supplier"
    assert _books(owner)["inventory"] == 50000
