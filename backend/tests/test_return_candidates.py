"""ADR-158: the Return screen's list — sold lines that can come back, bought goods that can go back."""

from tests.conftest import login, signup
from tests.test_purchases import _dev, _party

IMEI_A = "490154203237518"
IMEI_B = "356938035643809"
IMEI_C = "356789104552375"
C = "/api/v1/returns/candidates"


def _setup(owner, cat):
    dealer = _party(owner)  # a supplier
    cust = _party(owner, name="Ahmed Khan", phone="03219876543", kinds=("customer",))
    pur = owner.post(
        "/api/v1/purchases",
        json={
            "kind": "supplier",
            "party_id": dealer["id"],
            "devices": [
                {"device": _dev(cat, IMEI_A), "cost": 4000, "asking_price": 5000},
                {"device": _dev(cat, IMEI_B), "cost": 4200, "asking_price": 5200},
            ],
            "paid": 5000,
        },
    ).json()
    walk = owner.post(
        "/api/v1/purchases",
        json={
            "kind": "walk_in",
            "party_id": cust["id"],
            "devices": [{"device": _dev(cat, IMEI_C, condition="used"), "cost": 3000}],
            "paid": 3000,
        },
    ).json()
    a = pur["lines"][0]["device_id"]
    inv = owner.post(
        "/api/v1/sales",
        json={"party_id": cust["id"], "devices": [{"device_id": a, "price": 5000}], "paid": 2000},
    ).json()
    return dealer, cust, pur, walk, inv


def test_sold_lines_are_listed_until_they_come_back(owner, cat):
    _dealer, cust, _pur, _walk, inv = _setup(owner, cat)
    rows = owner.get(C, params={"mode": "sale"}).json()
    assert len(rows) == 1
    r = rows[0]
    assert r["doc_no"] == inv["no"] and r["imei1"] == IMEI_A and r["party_name"] == "Ahmed Khan"
    assert r["party_kind"] == "customer" and r["label"].startswith("Nokia")
    assert r["amount"] == "5000.00" and r["bill_paid"] == "2000.00" and r["bill_due"] == "3000.00"
    # found by IMEI, by bill number, by the person; not by something else
    for q in (IMEI_A[-6:], inv["no"], "ahmed", "0321987"):
        assert len(owner.get(C, params={"mode": "sale", "q": q}).json()) == 1, q
    assert owner.get(C, params={"mode": "sale", "q": "zzzz"}).json() == []
    assert owner.get(C, params={"mode": "sale", "who": "dealer"}).json() == []
    assert len(owner.get(C, params={"mode": "sale", "who": "customer"}).json()) == 1
    # once it is back it is no longer offered
    r = owner.post(
        "/api/v1/returns/sale",
        json={"invoice_id": inv["id"], "line_ids": [r["line_id"]], "settlement": "credit"},
    )
    assert r.status_code == 201, r.text
    assert owner.get(C, params={"mode": "sale"}).json() == []
    assert cust["id"]


def test_bought_goods_are_listed_while_they_are_in_the_shop(owner, cat):
    dealer, _cust, pur, walk, _inv = _setup(owner, cat)
    rows = owner.get(C, params={"mode": "purchase"}).json()
    # A was sold, so only B (the dealer's) and C (bought from a customer) can go back
    assert {r["imei1"] for r in rows} == {IMEI_B, IMEI_C}
    by = {r["imei1"]: r for r in rows}
    assert by[IMEI_B]["party_kind"] == "dealer" and by[IMEI_C]["party_kind"] == "customer"
    assert by[IMEI_B]["doc_no"] == pur["no"] and by[IMEI_B]["amount"] == "4200.00"
    assert by[IMEI_B]["bill_due"] == "3200.00" and by[IMEI_C]["bill_due"] == "0.00"
    assert [
        r["imei1"] for r in owner.get(C, params={"mode": "purchase", "who": "dealer"}).json()
    ] == [IMEI_B]
    line = next(ln for ln in walk["lines"] if ln["imei1"] == IMEI_C)
    r = owner.post(
        "/api/v1/returns/purchase",
        json={"purchase_id": walk["id"], "line_ids": [line["id"]], "refund_amount": 3000},
    )
    assert r.status_code == 201, r.text
    assert {r["imei1"] for r in owner.get(C, params={"mode": "purchase"}).json()} == {IMEI_B}
    assert dealer["id"]


def test_the_purchases_side_needs_cost_and_another_shop_sees_nothing(client, owner, cat):
    _setup(owner, cat)
    owner.post(
        "/api/v1/staff",
        json={"name": "Bilal", "phone": "03211112222", "password": "secret123", "role": "salesman"},
    )
    s = login(client, "03211112222")
    assert len(s.get(C, params={"mode": "sale"}).json()) == 1
    assert s.get(C, params={"mode": "purchase"}).status_code == 403
    other = signup(client, phone="03119876543", shop_name="Other Shop")
    assert other.get(C, params={"mode": "sale"}).json() == []
    assert other.get(C, params={"mode": "purchase"}).json() == []
    assert owner.get(C, params={"mode": "nothing"}).status_code == 422
