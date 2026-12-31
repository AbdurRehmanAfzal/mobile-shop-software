"""ADR-160: the sale-returns list and the purchase-returns list — filters, totals, by brand and
model, by person with the balance now, and the same list as a file. Every figure is the returns
report's (ADR-097), narrowed and added up."""

from decimal import Decimal

from tests.conftest import login
from tests.test_purchases import _dev, _party

L = "/api/v1/returns/ledger"
IMEIS = ["490154203237518", "356938035643809", "356789104552375", "351756051523999"]


def _setup(owner, cat):
    brands = owner.get("/api/v1/catalogue/brands").json()
    sam = next(b for b in brands if b["name"] == "Samsung")
    sam_model = owner.get("/api/v1/catalogue/models", params={"brand_id": sam["id"]}).json()[0]
    dealer = _party(owner)  # a supplier
    buyer = _party(owner, name="City Mobile", phone="03004441111", kinds=("shop",))
    cust = _party(owner, name="Ahmed Khan", phone="03219876543", kinds=("customer",))
    samsung = {"brand_id": sam["id"], "model_id": sam_model["id"]}
    pur = owner.post(
        "/api/v1/purchases",
        json={
            "kind": "supplier",
            "party_id": dealer["id"],
            "devices": [
                {"device": _dev(cat, IMEIS[0]), "cost": 4000},
                {"device": _dev(cat, IMEIS[1]), "cost": 4000},
                {"device": {**_dev(cat, IMEIS[2]), **samsung}, "cost": 30000},
                {"device": _dev(cat, IMEIS[3]), "cost": 4000},
            ],
            "paid": 20000,
        },
    ).json()
    dev = {ln["imei1"]: ln["device_id"] for ln in pur["lines"]}

    def sell(party, imei, price, paid):
        r = owner.post(
            "/api/v1/sales",
            json={
                "party_id": party["id"],
                "devices": [{"device_id": dev[imei], "price": price}],
                "paid": paid,
            },
        )
        assert r.status_code == 201, r.text
        return r.json()

    s1 = sell(cust, IMEIS[0], 5000, 2000)  # udhaar 3,000
    s2 = sell(buyer, IMEIS[2], 35000, 35000)  # a dealer buys the Samsung, paid
    # the customer's Nokia comes back: nothing handed over, it comes off his udhaar
    r1 = owner.post(
        "/api/v1/returns/sale",
        json={
            "invoice_id": s1["id"],
            "line_ids": [s1["lines"][0]["id"]],
            "settlement": "credit",
            "reason_code": "fault",
        },
    )
    assert r1.status_code == 201, r1.text
    # the dealer's Samsung comes back: 34,000 handed back, 1,000 kept
    r2 = owner.post(
        "/api/v1/returns/sale",
        json={
            "invoice_id": s2["id"],
            "line_ids": [s2["lines"][0]["id"]],
            "settlement": "refund",
            "refund_amount": 34000,
            "kept_amount": 1000,
            "reason_code": "changed_mind",
        },
    )
    assert r2.status_code == 201, r2.text
    # one Nokia goes back to the dealer: it comes off what the shop owes him
    line = next(ln for ln in pur["lines"] if ln["imei1"] == IMEIS[3])
    r3 = owner.post(
        "/api/v1/returns/purchase",
        json={"purchase_id": pur["id"], "line_ids": [line["id"]], "refund_amount": 0},
    )
    assert r3.status_code == 201, r3.text
    return {"dealer": dealer, "buyer": buyer, "cust": cust, "sam_model": sam_model, "pur": pur}


def test_the_sale_returns_list_with_its_filters_and_totals(owner, cat):
    s = _setup(owner, cat)
    d = owner.get(L, params={"side": "sale"}).json()
    t = d["totals"]
    assert t["count"] == 2 and t["pieces"] == 2
    assert t["amount"] == "40000.00" and t["refund"] == "34000.00" and t["kept"] == "1000.00"
    assert t["to_khata"] == "5000.00"
    # the same figures as the returns report (ADR-097)
    rep = owner.get("/api/v1/returns/report").json()["sale"]["totals"]
    assert all(Decimal(t[k]) == Decimal(rep[k]) for k in ("amount", "refund", "kept", "to_khata"))
    # owner 2026-12-31: the shop's profit on these pieces now = sale profit − taken back + cut
    keys = ("profit_undone", "net", "profit_left")
    assert all(Decimal(t[k]) == Decimal(rep[k]) for k in keys)
    assert Decimal(t["profit_left"]) == Decimal(t["profit_undone"]) + Decimal(t["net"])
    assert sum(Decimal(r["profit_left"]) for r in d["rows"]) == Decimal(t["profit_left"])
    assert sum(Decimal(p["profit_left"]) for p in d["by_party"]) == Decimal(t["profit_left"])
    # by brand and model
    brands = {b["brand"]: b for b in d["by_brand"]}
    assert brands["Samsung"]["pieces"] == 1 and brands["Samsung"]["amount"] == "35000.00"
    assert brands["Nokia"]["models"][0]["pieces"] == 1
    # by person, with the balance now: the customer's udhaar is gone, the dealer's khata is level
    people = {p["name"]: p for p in d["by_party"]}
    assert people["Ahmed Khan"]["kind"] == "customer" and people["City Mobile"]["kind"] == "dealer"
    assert people["Ahmed Khan"]["to_khata"] == "5000.00"
    assert (
        people["City Mobile"]["refund"] == "34000.00" and people["City Mobile"]["kept"] == "1000.00"
    )
    assert Decimal(people["City Mobile"]["balance"]) == 0

    # the filters keep whole returns
    def one(**p):
        return owner.get(L, params={"side": "sale", **p}).json()

    assert one(who="dealer")["totals"]["amount"] == "35000.00"
    assert one(who="customer")["totals"]["count"] == 1
    assert one(party_id=s["cust"]["id"])["rows"][0]["party_name"] == "Ahmed Khan"
    assert one(brand="samsung")["totals"]["count"] == 1
    assert one(brand="Nokia")["rows"][0]["items"][0]["imei"] == IMEIS[0]
    assert one(model=s["sam_model"]["name"])["totals"]["amount"] == "35000.00"
    assert one(q=IMEIS[0][-6:])["totals"]["count"] == 1 and one(q="city")["totals"]["count"] == 1
    assert one(q="zzzz")["totals"] == {**one(q="zzzz")["totals"], "count": 0, "amount": "0.00"}
    # the filters offer what the period holds, also when the list is narrowed
    opts = one(who="dealer")["options"]
    assert opts["brands"] == ["Nokia", "Samsung"] and len(opts["parties"]) == 2
    # another month: nothing
    assert one(date_from="2020-01-01", date_to="2020-01-31")["totals"]["count"] == 0
    assert owner.get(
        L, params={"date_from": "2026-02-01", "date_to": "2026-01-01"}
    ).status_code in (
        400,
        422,
    )


def test_the_purchase_returns_list_and_who_may_see_it(client, owner, other_owner, cat):
    s = _setup(owner, cat)
    d = owner.get(L, params={"side": "purchase"}).json()
    assert d["totals"]["count"] == 1 and d["totals"]["amount"] == "4000.00"
    assert d["totals"]["refund"] == "0.00" and d["totals"]["to_khata"] == "4000.00"
    row = d["rows"][0]
    assert row["party_name"] == "Rehman Traders" and row["party_kind"] == "dealer"
    assert row["items"][0]["imei"] == IMEIS[3] and row["items"][0]["brand"] == "Nokia"
    # the dealer was owed 42,000 − 20,000 = 22,000; the return took 4,000 off
    assert Decimal(d["by_party"][0]["balance"]) == Decimal(-18000)
    assert owner.get(L, params={"side": "purchase", "who": "customer"}).json()["rows"] == []
    owner.post(
        "/api/v1/staff",
        json={"name": "Bilal", "phone": "03211112222", "password": "secret123", "role": "salesman"},
    )
    sm = login(client, "03211112222")
    assert sm.get(L, params={"side": "purchase"}).status_code == 403
    assert sm.get(L, params={"side": "sale"}).status_code == 200
    assert other_owner.get(L, params={"side": "sale"}).json()["rows"] == []
    assert s["dealer"]["id"]


def test_the_list_as_a_file_adds_up_to_the_totals(owner, cat):
    _setup(owner, cat)
    r = owner.get(f"{L}/sheet", params={"side": "sale", "format": "csv"})
    assert r.status_code == 200, r.text
    lines = [ln for ln in r.text.strip().splitlines() if ln]
    assert "Return" in lines[0] and "To khata" in lines[0] and "Sold for" in lines[0]
    assert len(lines) == 1 + 2 + 1  # head, two returns, the total
    assert lines[-1].startswith("Total of the list") and "40000" in lines[-1]
    assert "Profit now" in lines[0] and "Effect on profit" in lines[0]
    assert "34000" in lines[-1] and "5000" in lines[-1]
    # as filtered
    r = owner.get(f"{L}/sheet", params={"side": "sale", "format": "csv", "who": "dealer"})
    assert len([ln for ln in r.text.strip().splitlines() if ln]) == 3 and "City Mobile" in r.text
    # the purchases side, and the other formats
    r = owner.get(f"{L}/sheet", params={"side": "purchase", "format": "csv"})
    assert "Bought for" in r.text and "Rehman Traders" in r.text
    assert "Profit now" not in r.text  # a return to a supplier has no sale profit
    for fmt in ("xlsx", "pdf"):
        assert owner.get(f"{L}/sheet", params={"side": "sale", "format": fmt}).status_code == 200
    ur = owner.get(f"{L}/sheet", params={"side": "sale", "format": "csv", "lang": "ur"})
    assert "واپسی" in ur.text
