"""Shopkeepers 2026-12-19 (ADR-192 to ADR-195): purchase orders, a customer's udhaar limit, an
item's sub-category, the month's salary + commission sheet, the trade-in guide and the warranties
about to end. None of them posts: the trial balance is the same before and after."""

import datetime as dt
from decimal import Decimal as D

from app.core.clock import today as shop_today
from tests.conftest import login
from tests.test_accessories import _acc
from tests.test_devices import _stock
from tests.test_purchases import _party
from tests.test_reports_owner import A, B

PO = "/api/v1/purchase-orders"
TODAY = shop_today()


def _ok(r, code=200):
    assert r.status_code == code, r.text
    return r.json() if r.content else None


def _tb(c):
    return c.get("/api/v1/reports/trial-balance").json()


def _salesman(client, owner):
    _ok(
        owner.post(
            "/api/v1/staff",
            json={
                "name": "Ali",
                "phone": "03451112299",
                "password": "secret123",
                "role": "salesman",
            },
        ),
        201,
    )
    return login(client, "03451112299")


def test_purchase_order_is_a_note_with_its_whole_life(client, owner, other_owner):
    sup = _party(owner, name="Hall Road Traders", phone="03001234567", kinds=("supplier",))
    before = _tb(owner)
    body = {
        "party_id": sup["id"],
        "expected_date": (TODAY - dt.timedelta(days=1)).isoformat(),
        "lines": [
            {"name": "  Type-C   cable ", "qty": 50, "rate": 120},
            {"name": "Charger 20W", "qty": 10, "rate": 650},
        ],
        "notes": "by bus",
    }
    o = _ok(owner.post(PO, json=body), 201)
    assert o["no"] == "PO-000001" and D(o["total"]) == 12500 and o["pieces"] == 60
    assert o["lines"][0]["name"] == "Type-C cable" and o["status"] == "open" and o["late"] is True
    assert owner.get("/api/v1/reports/overview").json()["alerts"]["orders_late"] == 1

    # corrected in place while open
    body["lines"][0]["qty"] = 40
    o = _ok(owner.put(f"{PO}/{o['id']}", json=body))
    assert D(o["total"]) == 11300
    lst = _ok(owner.get(PO))
    assert lst["open"] == 1 and D(lst["open_total"]) == 11300

    # received: closed, and no longer changed
    o = _ok(owner.post(f"{PO}/{o['id']}/receive", json={}))
    assert o["status"] == "received" and o["late"] is False
    assert owner.put(f"{PO}/{o['id']}", json=body).status_code == 409
    assert owner.post(f"{PO}/{o['id']}/cancel", json={"reason": "not needed"}).status_code == 409
    # by mistake: open again, then cancelled with a reason
    assert _ok(owner.post(f"{PO}/{o['id']}/reopen"))["status"] == "open"
    assert owner.post(f"{PO}/{o['id']}/cancel", json={"reason": "x"}).status_code == 422
    o = _ok(owner.post(f"{PO}/{o['id']}/cancel", json={"reason": "supplier has none"}))
    assert o["status"] == "cancelled" and o["close_reason"] == "supplier has none"
    lst = _ok(owner.get(f"{PO}?status=cancelled&q=hall"))
    assert [x["id"] for x in lst["rows"]] == [o["id"]] and lst["open"] == 0

    # it moved nothing: the supplier's khata and the books are as they were
    assert D(owner.get(f"/api/v1/parties/{sup['id']}").json()["balance"]) == 0
    assert _tb(owner) == before
    # another shop does not see it; a salesman (no cost) has no orders at all
    assert other_owner.get(f"{PO}/{o['id']}").status_code == 404
    assert _salesman(client, owner).get(PO).status_code == 403


def test_udhaar_limit_stops_a_sale_until_the_owner_allows(client, owner, cat):
    d = _stock(owner, cat, imei=A, condition="box_pack", cost_price=500, asking_price=1000)
    ali = _party(owner, name="Ali Raza", phone="03211111111", kinds=("customer",))
    assert ali["credit_limit"] is None
    r = _ok(owner.patch(f"/api/v1/parties/{ali['id']}", json={"credit_limit": 600}))
    assert D(r["credit_limit"]) == 600
    sale = {"party_id": ali["id"], "devices": [{"device_id": d["id"], "price": 1000}], "paid": 300}
    seller = _salesman(client, owner)
    r = seller.post("/api/v1/sales", json=sale)
    assert r.status_code == 409 and r.json()["error"]["code"] == "credit_limit", r.text
    # the salesman cannot allow it himself
    assert seller.post("/api/v1/sales", json={**sale, "over_limit_ok": True}).status_code == 409
    # within the limit it goes through for anyone: 1,000 − 400 = 600
    assert owner.post("/api/v1/sales", json=sale).status_code == 409
    _ok(owner.post("/api/v1/sales", json={**sale, "over_limit_ok": True}), 201)
    assert D(owner.get(f"/api/v1/parties/{ali['id']}").json()["balance"]) == 700
    # the limit taken off again: no check, as before
    r = _ok(owner.patch(f"/api/v1/parties/{ali['id']}", json={"credit_limit": None}))
    assert r["credit_limit"] is None
    d2 = _stock(owner, cat, imei=B, condition="box_pack", cost_price=500, asking_price=1000)
    _ok(
        seller.post(
            "/api/v1/sales",
            json={
                "party_id": ali["id"],
                "devices": [{"device_id": d2["id"], "price": 1000}],
                "paid": 0,
            },
        ),
        201,
    )


def test_an_items_sub_category(owner):
    a = _acc(owner, subcategory="Fast chargers")
    b = _acc(owner, name="Car charger", sku="CAR-1")
    assert a["subcategory"] == "Fast chargers" and b["subcategory"] is None
    ids = [x["id"] for x in owner.get("/api/v1/accessories?subcategory=fast chargers").json()]
    assert ids == [a["id"]]
    subs = owner.get("/api/v1/accessories/options").json()["subcategories"]
    assert subs == [{"category": "charger", "name": "Fast chargers"}]
    r = _ok(owner.patch(f"/api/v1/accessories/{b['id']}", json={"subcategory": "Car"}))
    assert r["subcategory"] == "Car"


def test_salary_sheet_is_derived_and_posts_nothing(client, owner, cat, db):
    from app.modules.expenses.service import seed_categories

    seed_categories(db)
    db.commit()
    seller = _salesman(client, owner)
    ref = next(p["ref"] for p in owner.get("/api/v1/expenses/staff").json() if p["name"] == "Ali")
    d = _stock(owner, cat, imei=A, condition="box_pack", cost_price=600, asking_price=1000)
    _ok(
        seller.post(
            "/api/v1/sales", json={"devices": [{"device_id": d["id"], "price": 1000}], "paid": 1000}
        ),
        201,
    )
    before = _tb(owner)

    # no terms yet: nothing earned
    row = next(r for r in _ok(owner.get("/api/v1/staff-pay"))["rows"] if r["ref"] == ref)
    assert D(row["salary"]) == 0 and D(row["commission"]) == 0 and D(row["sales"]) == 1000

    # the salesman cannot set terms; the owner can
    terms = {"ref": ref, "salary": 30000, "commission_pct": 2, "commission_on": "sales"}
    assert seller.put("/api/v1/staff-pay/terms", json=terms).status_code == 403
    assert owner.put("/api/v1/staff-pay/terms", json=terms).status_code == 204
    sheet = _ok(owner.get(f"/api/v1/staff-pay?month={TODAY:%Y-%m}"))
    row = next(r for r in sheet["rows"] if r["ref"] == ref)
    assert D(row["commission"]) == 20 and D(row["earned"]) == 30020 and D(row["left"]) == 30020
    assert row["bills"] == 1 and D(row["profit"]) == 400

    # commission on profit instead: 10 % of 400
    owner.put(
        "/api/v1/staff-pay/terms", json={**terms, "commission_pct": 10, "commission_on": "profit"}
    )
    row = next(r for r in _ok(owner.get("/api/v1/staff-pay"))["rows"] if r["ref"] == ref)
    assert D(row["commission"]) == 40
    assert _tb(owner) == before  # terms and the sheet moved no money

    # an advance given this month comes off what is left
    cats = owner.get("/api/v1/expenses/categories").json()
    adv = next(c for c in cats if c["key"] == "advance")
    _ok(
        owner.post(
            "/api/v1/expenses", json={"category_id": adv["id"], "amount": 5000, "staff": ref}
        ),
        201,
    )
    sheet = _ok(owner.get("/api/v1/staff-pay"))
    row = next(r for r in sheet["rows"] if r["ref"] == ref)
    assert D(row["given"]) == 5000 and D(row["left"]) == 30040 - 5000
    assert D(sheet["totals"]["left"]) == sum(D(r["left"]) for r in sheet["rows"])
    # another month: the salary stands, nothing sold or given
    old = next(
        r for r in _ok(owner.get("/api/v1/staff-pay?month=2020-01"))["rows"] if r["ref"] == ref
    )
    assert D(old["given"]) == 0 and D(old["commission"]) == 0 and D(old["left"]) == 30000
    # the owner is never staff
    assert owner.put(
        "/api/v1/staff-pay/terms", json={**terms, "ref": f"user:{owner.me['user']['id']}"}
    ).status_code in (404, 422)


def test_trade_in_guide_reads_the_shops_own_books(client, owner, cat):
    d = _stock(owner, cat, imei=A, condition="used", cost_price=800, asking_price=1500)
    _stock(owner, cat, imei=B, condition="used", cost_price=1200, asking_price=1500)
    _ok(
        owner.post(
            "/api/v1/sales",
            json={
                "devices": [{"device_id": d["id"], "price": 1400}],
                "paid": 1400,
                "override_reason": "known seller",
            },
        ),
        201,
    )
    g = _ok(owner.get(f"/api/v1/devices/valuation?model_id={cat['model']['id']}"))
    assert (
        g["bought"]["count"] == 2
        and D(g["bought"]["low"]) == 800
        and D(g["bought"]["high"]) == 1200
    )
    assert (
        D(g["bought"]["avg"]) == 1000 and g["sold"]["count"] == 1 and D(g["sold"]["last"]) == 1400
    )
    # box-pack units are a different thing
    assert (
        _ok(owner.get(f"/api/v1/devices/valuation?model_id={cat['model']['id']}&used=false"))[
            "bought"
        ]["count"]
        == 0
    )
    assert (
        _salesman(client, owner)
        .get(f"/api/v1/devices/valuation?model_id={cat['model']['id']}")
        .status_code
        == 403
    )


def test_warranty_about_to_end(owner, cat):
    d = _stock(owner, cat, imei=A, condition="box_pack", cost_price=500, asking_price=1000)
    far = _stock(owner, cat, imei=B, condition="box_pack", cost_price=500, asking_price=1000)
    ali = _party(owner, name="Ali Raza", phone="03211111111", kinds=("customer",))
    _ok(
        owner.post(
            "/api/v1/sales",
            json={
                "party_id": ali["id"],
                "devices": [{"device_id": d["id"], "price": 1000, "warranty_days": 5}],
                "paid": 1000,
            },
        ),
        201,
    )
    _ok(
        owner.post(
            "/api/v1/sales",
            json={
                "devices": [{"device_id": far["id"], "price": 1000, "warranty_days": 90}],
                "paid": 1000,
            },
        ),
        201,
    )
    rep = _ok(owner.get("/api/v1/reports/warranty-ending"))
    assert [(x["customer"], x["imei"], x["days_left"]) for x in rep["sold"]] == [("Ali Raza", A, 5)]
    assert owner.get("/api/v1/reports/overview").json()["alerts"]["warranty_ending"] == 1
    assert len(_ok(owner.get("/api/v1/reports/warranty-ending?days=90"))["sold"]) == 2


def test_an_order_goes_to_the_supplier_on_whatsapp(client, owner):
    sup = _party(owner, name="Hall Road Traders", phone="03001234567", kinds=("supplier",))
    lines = [
        {"name": "Type-C cable", "qty": 50, "rate": 120},
        {"name": "Glass", "qty": 5, "rate": 0},
    ]
    o = _ok(owner.post(PO, json={"party_id": sup["id"], "lines": lines}), 201)
    for lang in ("en", "ur", "roman"):
        m = _ok(owner.get(f"/api/v1/share/message?kind=order&id={o['id']}&lang={lang}"))
        assert (
            "PO-000001" in m["text"] and "Type-C cable × 50" in m["text"] and "6,000" in m["text"]
        )
        assert "2. Glass × 5\n" in m["text"] and m["phone"] == "03001234567"
    assert (
        _salesman(client, owner).get(f"/api/v1/share/message?kind=order&id={o['id']}").status_code
        == 403
    )
