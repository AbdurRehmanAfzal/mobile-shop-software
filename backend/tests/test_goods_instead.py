"""ADR-164: a phone or an item instead of money. No new kind of entry — goods taken are stock
bought from that person with nothing paid, goods given are a sale to him on udhaar; both meet the
other bill on his khata. This pins what the app's panel promises."""

from decimal import Decimal

from tests.test_purchases import _dev, _party

A, B, C = "490154203237518", "356938035643809", "356789104552375"


def _bal(owner, party) -> Decimal:
    return Decimal(owner.get(f"/api/v1/parties/{party['id']}").json()["balance"])


def test_goods_taken_and_given_settle_the_khata(owner, cat):
    dealer = _party(owner)
    cust = _party(owner, name="Ahmed Khan", phone="03219876543", kinds=("customer",))
    # the shop buys two phones from the dealer: 8,000, of which 2,000 paid → it owes 6,000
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
    assert _bal(owner, dealer) == -6000
    a, b = (ln["device_id"] for ln in pur["lines"])

    # a customer buys one on udhaar: he owes 5,000
    r = owner.post(
        "/api/v1/sales",
        json={"party_id": cust["id"], "devices": [{"device_id": a, "price": 5000}], "paid": 0},
    )
    assert r.status_code == 201, r.text
    assert _bal(owner, cust) == 5000
    cash = Decimal(owner.get("/api/v1/ledger/accounts").json()[0]["balance"])

    # he gives a used phone worth 3,000 instead of money: bought from him, nothing paid
    r = owner.post(
        "/api/v1/purchases",
        json={
            "kind": "walk_in",
            "party_id": cust["id"],
            "devices": [{"device": _dev(cat, C, condition="used"), "cost": 3000}],
            "paid": 0,
        },
    )
    assert r.status_code == 201, r.text
    assert _bal(owner, cust) == 2000  # 5,000 owed less the phone
    took = owner.get(f"/api/v1/devices/imei/{C}").json()["device"]
    assert took["status"] == "in_stock" and took["cost_price"] == "3000.00"

    # the shop gives the dealer the other phone instead of money: sold to him on udhaar, 5,500
    r = owner.post(
        "/api/v1/sales",
        json={"party_id": dealer["id"], "devices": [{"device_id": b, "price": 5500}], "paid": 0},
    )
    assert r.status_code == 201, r.text
    assert _bal(owner, dealer) == -500  # 6,000 owed less the phone given
    assert r.json()["profit"] == "1500.00"  # given at 5,500, it cost 4,000

    # no money moved in either, and the books balance
    assert Decimal(owner.get("/api/v1/ledger/accounts").json()[0]["balance"]) == cash
    assert owner.get("/api/v1/reports/trial-balance").json()["balanced"] is True


def test_one_old_phone_for_one_phone_is_the_exchange_with_cash_back(owner, cat):
    """the owner's example: the buyer's phone is worth more than the one he takes"""
    dealer = _party(owner)
    cust = _party(owner, name="Ahmed Khan", phone="03219876543", kinds=("customer",))
    pur = owner.post(
        "/api/v1/purchases",
        json={
            "kind": "supplier",
            "party_id": dealer["id"],
            "devices": [{"device": _dev(cat, A), "cost": 12000, "asking_price": 15000}],
            "paid": 12000,
        },
    ).json()
    r = owner.post(
        "/api/v1/exchanges",
        json={
            "party_id": cust["id"],
            "trade_in": [{"device": _dev(cat, B, condition="used"), "cost": 16000}],
            "devices": [{"device_id": pur["lines"][0]["device_id"], "price": 15000}],
            "refund": 1000,
        },
    )
    assert r.status_code == 201, r.text
    assert r.json()["new_balance"] == "0.00" and _bal(owner, cust) == 0
