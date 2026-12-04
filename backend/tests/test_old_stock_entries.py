"""ADR-168: old stock has its own list, and a wrong cost on it is corrected by a dated correction
(stock against the owner's capital) — nothing erased, the books still balance."""

from tests.conftest import login

A, B, C = "490154203237518", "356938035643809", "352099001761481"


def _old(owner, cat, imei, cost, **kw):
    body = {
        "imei1": imei,
        "brand_id": cat["brand"]["id"],
        "model_id": cat["model"]["id"],
        "condition": "box_pack",
        "pta_status": "pta_approved",
        "warranty_months": 0,
        "cost_price": cost,
        **kw,
    }
    r = owner.post("/api/v1/devices/opening-stock", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def _books(owner):
    tb = owner.get("/api/v1/reports/trial-balance").json()
    assert tb["balanced"] is True
    bs = owner.get("/api/v1/reports/balance-sheet").json()
    assert bs["balanced"] is True
    return next(r["amount"] for r in bs["assets"] if r["key"] == "inventory")


def test_the_list_and_a_corrected_cost(owner, cat, client):
    d1 = _old(owner, cat, A, 175000, asking_price=190000)
    d2 = _old(owner, cat, B, 800)
    d3 = _old(owner, cat, C, 500)
    assert _books(owner) == "176300.00"

    e = owner.get("/api/v1/devices/opening-stock/entries").json()
    assert (
        e["totals"]["entries"] == 3
        and e["totals"]["held"] == 3
        and e["totals"]["cost"] == "176300.00"
    )
    row = next(r for r in e["rows"] if r["device_id"] == d1["id"])
    assert (
        row["cost_entered"] == "175000.00"
        and row["can_fix_cost"]
        and row["can_remove"]
        and not row["corrected"]
    )

    # the cost was typed wrong: 175,000 should have been 17,500
    r = owner.post(
        f"/api/v1/devices/{d1['id']}/opening-cost",
        json={"cost": 17500, "reason": "typed one zero too many"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["cost_price"] == "17500.00"
    assert _books(owner) == "18800.00"
    hist = owner.get(f"/api/v1/devices/{d1['id']}/history").json()
    fix = next(h for h in hist if h["type"] == "corrected")
    assert fix["data"]["from"] == "175000.00" and fix["data"]["to"] == "17500.00"
    # the same cost again is refused; a second correction starts from the corrected cost
    assert (
        owner.post(
            f"/api/v1/devices/{d1['id']}/opening-cost", json={"cost": 17500, "reason": "again"}
        ).json()["error"]["code"]
        == "same_cost"
    )
    assert (
        owner.post(
            f"/api/v1/devices/{d1['id']}/opening-cost",
            json={"cost": 18000, "reason": "the real cost"},
        ).status_code
        == 200
    )
    assert _books(owner) == "19300.00"

    e = owner.get("/api/v1/devices/opening-stock/entries").json()
    row = next(r for r in e["rows"] if r["device_id"] == d1["id"])
    assert row["cost_entered"] == "175000.00" and row["cost_now"] == "18000.00" and row["corrected"]
    assert e["totals"]["cost"] == "19300.00" and e["totals"]["corrected"] == 1

    # sold: counted as sold, its cost can no longer be changed, and it cannot be removed
    assert (
        owner.post(
            "/api/v1/sales",
            json={"devices": [{"device_id": d2["id"], "price": 1200}], "paid": 1200},
        ).status_code
        == 201
    )
    r = owner.post(f"/api/v1/devices/{d2['id']}/opening-cost", json={"cost": 900, "reason": "late"})
    assert r.status_code == 409 and r.json()["error"]["code"] == "cost_after_sale"
    # removed: kept in the list as removed, out of the totals
    assert (
        owner.post(
            f"/api/v1/devices/{d3['id']}/cancel-opening", json={"reason": "typed twice"}
        ).status_code
        == 200
    )
    e = owner.get("/api/v1/devices/opening-stock/entries").json()
    by = {r["device_id"]: r for r in e["rows"]}
    assert (
        by[d2["id"]]["state"] == "sold"
        and not by[d2["id"]]["can_fix_cost"]
        and not by[d2["id"]]["can_remove"]
    )
    assert by[d3["id"]]["state"] == "removed" and not by[d3["id"]]["can_fix_cost"]
    assert e["totals"] | {"by_category": None} == {
        "entries": 2,
        "held": 1,
        "sold": 1,
        "left": 0,
        "removed": 1,
        "corrected": 1,
        "cost": "18800.00",
        "cost_held": "18000.00",
        "by_category": None,
    }
    assert _books(owner) == "18000.00"

    # the filters ask the server
    assert [
        r["device_id"]
        for r in owner.get(
            "/api/v1/devices/opening-stock/entries", params={"state": "sold"}
        ).json()["rows"]
    ] == [d2["id"]]
    assert [
        r["device_id"]
        for r in owner.get("/api/v1/devices/opening-stock/entries", params={"q": A[-6:]}).json()[
            "rows"
        ]
    ] == [d1["id"]]
    assert (
        owner.get("/api/v1/devices/opening-stock/entries", params={"category": "laptop"}).json()[
            "rows"
        ]
        == []
    )
    assert (
        owner.get("/api/v1/devices/opening-stock/entries", params={"date_to": "2000-01-01"}).json()[
            "totals"
        ]["entries"]
        == 0
    )

    # the download holds what the screen holds
    csv = owner.get("/api/v1/exports/old-stock-entries", params={"format": "csv"}).text
    assert "Cost now" in csv and A in csv and "Removed" in csv
    assert (
        owner.get("/api/v1/exports/old-stock-entries", params={"format": "pdf"}).status_code == 200
    )

    # a salesman: no cost in the list or the file, and no correction
    owner.post(
        "/api/v1/staff",
        json={"name": "Sales", "phone": "03451112277", "password": "secret123", "role": "salesman"},
    )
    s = login(client, "03451112277")
    se = s.get("/api/v1/devices/opening-stock/entries").json()
    assert se["totals"]["cost"] is None and all(
        r["cost_now"] is None and not r["can_fix_cost"] for r in se["rows"]
    )
    assert (
        s.post(
            f"/api/v1/devices/{d1['id']}/opening-cost", json={"cost": 1, "reason": "no"}
        ).status_code
        == 403
    )


def test_a_corrected_entry_is_removed_with_its_correction(owner, cat):
    d = _old(owner, cat, A, 8000)
    assert (
        owner.post(
            f"/api/v1/devices/{d['id']}/opening-cost",
            json={"cost": 800, "reason": "one zero too many"},
        ).status_code
        == 200
    )
    row = owner.get("/api/v1/devices/opening-stock/entries").json()["rows"][0]
    assert row["can_remove"] and row["cost_now"] == "800.00"
    assert (
        owner.post(
            f"/api/v1/devices/{d['id']}/cancel-opening", json={"reason": "not ours"}
        ).status_code
        == 200
    )
    assert _books(owner) == "0.00"
    e = owner.get("/api/v1/devices/opening-stock/entries").json()
    assert e["totals"]["entries"] == 0 and e["rows"][0]["state"] == "removed"


def test_a_unit_from_a_purchase_bill_is_not_old_stock(owner, cat):
    sup = owner.post(
        "/api/v1/parties",
        json={"name": "Rehman Traders", "phone": "03005555555", "kinds": ["supplier"]},
    ).json()
    r = owner.post(
        "/api/v1/purchases",
        json={
            "party_id": sup["id"],
            "kind": "supplier",
            "paid": 0,
            "devices": [
                {
                    "device": {
                        "imei1": A,
                        "brand_id": cat["brand"]["id"],
                        "model_id": cat["model"]["id"],
                        "condition": "box_pack",
                        "pta_status": "pta_approved",
                        "warranty_months": 0,
                    },
                    "cost": 900,
                }
            ],
        },
    )
    assert r.status_code == 201, r.text
    dev = owner.get("/api/v1/devices", params={"q": A}).json()[0]
    r = owner.post(
        f"/api/v1/devices/{dev['id']}/opening-cost", json={"cost": 800, "reason": "wrong"}
    )
    assert r.status_code == 409 and r.json()["error"]["code"] == "not_old_stock"
    assert owner.get("/api/v1/devices/opening-stock/entries").json()["totals"]["entries"] == 0


def test_another_shop_sees_nothing(owner, other_owner, cat):
    d = _old(owner, cat, A, 800)
    assert other_owner.get("/api/v1/devices/opening-stock/entries").json()["rows"] == []
    assert (
        other_owner.post(
            f"/api/v1/devices/{d['id']}/opening-cost", json={"cost": 1, "reason": "no"}
        ).status_code
        == 404
    )
