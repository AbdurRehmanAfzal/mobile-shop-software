"""Paid in several ways (shopkeepers 2026-12-29, ADR-211): a bill of 5,000 paid 2,000 in cash and
3,000 to the bank. Each part lands in its own money account, in the same posting; the khata, the
bill and the profit are what one payment of 5,000 would give."""

from decimal import Decimal

from tests.test_returns_audit import A, B, C, _books, _buy, _customer, _khata, _supplier

CASH = {"method": "cash"}
BANK = {"method": "online", "bank": "Meezan Bank", "reference": "TID 778"}


def _accounts(owner) -> dict:
    return {a["name"]: Decimal(a["balance"]) for a in owner.get("/api/v1/ledger/accounts").json()}


def _sell(owner, cust, dev_ids, price, paid, parts=None):
    body = {"devices": [{"device_id": d, "price": price} for d in dev_ids], "paid": paid}
    if cust is not None:
        body["party_id"] = cust["id"]
    if parts is not None:
        body["parts"] = parts
    return owner.post("/api/v1/sales", json=body)


def test_a_sale_paid_part_cash_part_bank(owner, cat):
    sup, cust = _supplier(owner), _customer(owner)
    dev = _buy(owner, cat, sup, [A], cost=4000)["lines"][0]["device_id"]
    before = _accounts(owner)
    r = _sell(
        owner,
        cust,
        [dev],
        5000,
        5000,
        [{"amount": 2000, "payment": CASH}, {"amount": 3000, "payment": BANK}],
    )
    assert r.status_code == 201, r.text
    inv = r.json()
    after = _accounts(owner)
    moved = {
        n: after[n] - before.get(n, Decimal(0))
        for n in after
        if after[n] != before.get(n, Decimal(0))
    }
    assert sorted(moved.values()) == [2000, 3000] and moved.get("Bank / Online") == 3000
    assert _khata(owner, cust) == 0 and inv["paid"] == "5000.00" and inv["status"] == "paid"
    parts = owner.get(f"/api/v1/sales/{inv['id']}").json()["pay_parts"]
    assert sorted(Decimal(p["amount"]) for p in parts) == [2000, 3000]
    assert any(p["kind"] == "bank" for p in parts)
    for fmt in ("a4", "thermal"):
        html = owner.get(f"/api/v1/sales/{inv['id']}/receipt?format={fmt}&lang=en").text
        assert "2,000" in html and "3,000" in html  # each way on the printed bill
    assert _books(owner)  # still balanced

    # the delete takes both parts back out of their accounts
    v = owner.post(f"/api/v1/sales/{inv['id']}/void", json={"reason": "test"})
    assert v.status_code == 200, v.text
    back = _accounts(owner)
    assert all(back[n] == before.get(n, Decimal(0)) for n in back)


def test_part_paid_part_udhaar_and_a_walk_in(owner, cat):
    sup, cust = _supplier(owner), _customer(owner)
    d1, d2 = (ln["device_id"] for ln in _buy(owner, cat, sup, [A, B], cost=4000)["lines"])
    # 10,000 bill: 1,000 cash + 4,000 bank now, 5,000 on udhaar
    r = _sell(
        owner,
        cust,
        [d1],
        10000,
        5000,
        [{"amount": 1000, "payment": CASH}, {"amount": 4000, "payment": BANK}],
    )
    assert r.status_code == 201, r.text
    assert _khata(owner, cust) == 5000 and r.json()["status"] == "partially_paid"
    # a walk-in pays all of it, in two ways
    w = _sell(
        owner,
        None,
        [d2],
        6000,
        6000,
        [{"amount": 2500, "payment": CASH}, {"amount": 3500, "payment": BANK}],
    )
    assert w.status_code == 201, w.text
    assert len(owner.get(f"/api/v1/sales/{w.json()['id']}").json()["pay_parts"]) == 2


def test_the_parts_must_add_up(owner, cat):
    sup, cust = _supplier(owner), _customer(owner)
    dev = _buy(owner, cat, sup, [A], cost=4000)["lines"][0]["device_id"]
    r = _sell(
        owner,
        cust,
        [dev],
        5000,
        5000,
        [{"amount": 2000, "payment": CASH}, {"amount": 2000, "payment": BANK}],
    )
    assert r.status_code == 422 and r.json()["error"]["code"] == "parts_total"
    assert owner.get(f"/api/v1/devices/{dev}").json()["status"] == "in_stock"  # nothing was saved


def test_a_purchase_paid_part_cash_part_bank(owner, cat):
    sup = _supplier(owner)
    before = _accounts(owner)
    from tests.test_purchases import _dev

    r = owner.post(
        "/api/v1/purchases",
        json={
            "kind": "supplier",
            "party_id": sup["id"],
            "devices": [{"device": _dev(cat, C), "cost": 50000, "asking_price": 55000}],
            "paid": 30000,
            "parts": [{"amount": 10000, "payment": CASH}, {"amount": 20000, "payment": BANK}],
        },
    )
    assert r.status_code == 201, r.text
    p = r.json()
    after = _accounts(owner)
    moved = {
        n: after[n] - before.get(n, Decimal(0))
        for n in after
        if after[n] != before.get(n, Decimal(0))
    }
    assert sorted(moved.values()) == [-20000, -10000] and moved["Bank / Online"] == -20000
    assert _khata(owner, sup) == -20000  # the shop still owes the dealer 20,000
    assert sorted(
        Decimal(x["amount"]) for x in owner.get(f"/api/v1/purchases/{p['id']}").json()["pay_parts"]
    ) == [10000, 20000]


def test_khata_money_taken_in_two_ways_is_two_payments(owner, cat):
    sup, cust = _supplier(owner), _customer(owner)
    dev = _buy(owner, cat, sup, [A], cost=4000)["lines"][0]["device_id"]
    inv = _sell(owner, cust, [dev], 5000, 0).json()
    r = owner.post(
        "/api/v1/payments/split",
        json={
            "party_id": cust["id"],
            "direction": "in",
            "amount": 5000,
            "parts": [{"amount": 2000, "payment": CASH}, {"amount": 3000, "payment": BANK}],
        },
    )
    assert r.status_code == 201, r.text
    pays = r.json()
    assert [Decimal(p["amount"]) for p in pays] == [2000, 3000] and pays[0]["no"] != pays[1]["no"]
    assert _khata(owner, cust) == 0
    assert owner.get(f"/api/v1/sales/{inv['id']}").json()["status"] == "paid"
    # a wrong sum saves nothing
    bad = owner.post(
        "/api/v1/payments/split",
        json={
            "party_id": cust["id"],
            "direction": "in",
            "amount": 100,
            "parts": [{"amount": 30, "payment": CASH}, {"amount": 30, "payment": BANK}],
        },
    )
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "parts_total"


def test_lending_given_in_two_ways(owner, cat):
    cust = _customer(owner)
    r = owner.post(
        "/api/v1/payments/split",
        json={
            "party_id": cust["id"],
            "direction": "out",
            "purpose": "lending",
            "amount": 5000,
            "parts": [{"amount": 2000, "payment": CASH}, {"amount": 3000, "payment": BANK}],
        },
    )
    assert r.status_code == 201, r.text
    assert _khata(owner, cust) == 5000
    lend = owner.get(f"/api/v1/payments/lending/{cust['id']}").json()
    assert Decimal(lend["lending"]) == 5000 and len(lend["entries"]) == 2


def test_udhaar_with_the_part_paid_now_in_two_ways(owner, cat):
    """owner 2026-12-30: udhaar, and what he pays now comes 1,000 cash + 2,000 bank — the app
    sends paid = their sum; the rest (7,000) stays on the khata"""
    sup, cust = _supplier(owner), _customer(owner)
    dev = _buy(owner, cat, sup, [A], cost=4000)["lines"][0]["device_id"]
    r = _sell(
        owner,
        cust,
        [dev],
        10000,
        3000,
        [{"amount": 1000, "payment": CASH}, {"amount": 2000, "payment": BANK}],
    )
    assert r.status_code == 201, r.text
    assert _khata(owner, cust) == 7000 and r.json()["status"] == "partially_paid"
    parts = owner.get(f"/api/v1/sales/{r.json()['id']}").json()["pay_parts"]
    assert sorted(Decimal(p["amount"]) for p in parts) == [1000, 2000]


def test_a_fee_received_in_two_ways(client, owner, monkeypatch):
    """the provider records a fee paid 2,000 cash + 3,000 to the bank: one payment, its "how"
    says both; parts that do not add up are refused and nothing is saved"""
    from tests.test_plan_reminders import _admin

    admin = _admin(client, monkeypatch)
    url = f"/api/v1/admin/shops/{owner.shop_id}/payments"
    bad = admin.post(
        url,
        json={
            "amount": 5000,
            "months": 1,
            "parts": [{"way": "Cash", "amount": 2000}, {"way": "Meezan Bank", "amount": 2000}],
        },
    )
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "parts_total"
    r = admin.post(
        url,
        json={
            "amount": 5000,
            "months": 1,
            "parts": [
                {"way": "Cash", "amount": 2000},
                {"way": "Meezan Bank", "amount": 3000, "reference": "TID 9"},
            ],
        },
    )
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["method"] == "Cash 2,000 + Meezan Bank 3,000" and p["reference"] == "TID 9"
    assert p["status"] == "approved"
