"""ADR-202: a person's own types (the shop's own words beside the five kinds), and old stock that
came from a person - only a mark: the books stay stock against the owner's capital, the person's
balance never moves."""

from tests.conftest import signup

IMEI = "490154203237518"


def _person(owner, **kw):
    r = owner.post("/api/v1/parties", json={"name": "Ali Traders", "kinds": ["supplier"], **kw})
    assert r.status_code == 201, r.text
    return r.json()


def test_own_types_on_a_person_and_the_filter(owner):
    p = _person(owner, tags=["  Committee ", "committee", "Rider"])
    assert p["tags"] == ["Committee", "Rider"]  # trimmed, no repeat whatever the capitals
    q = owner.post(
        "/api/v1/parties", json={"name": "Bilal", "kinds": ["customer"], "tags": ["کمیٹی"]}
    ).json()
    plain = owner.post("/api/v1/parties", json={"name": "Chaudhry", "kinds": ["customer"]}).json()
    assert plain["tags"] == []  # none, as before

    tags = owner.get("/api/v1/parties/tags").json()
    assert {t["tag"]: t["count"] for t in tags} == {"Committee": 1, "Rider": 1, "کمیٹی": 1}

    ids = [x["id"] for x in owner.get("/api/v1/parties", params={"tag": "committee"}).json()]
    assert ids == [p["id"]]
    ids = [x["id"] for x in owner.get("/api/v1/parties", params={"tag": "کمیٹی"}).json()]
    assert ids == [q["id"]]

    # changed and taken off
    r = owner.patch(f"/api/v1/parties/{p['id']}", json={"tags": ["Rider"]})
    assert r.status_code == 200 and r.json()["tags"] == ["Rider"]
    r = owner.patch(f"/api/v1/parties/{p['id']}", json={"tags": []})
    assert r.json()["tags"] == [] and r.json()["kinds"] == ["supplier"]
    assert {t["tag"] for t in owner.get("/api/v1/parties/tags").json()} == {"کمیٹی"}

    # at most ten
    r = owner.patch(f"/api/v1/parties/{p['id']}", json={"tags": [f"t{i}" for i in range(11)]})
    assert r.status_code == 422


def test_the_tags_stay_in_their_shop(owner, client):
    _person(owner, tags=["Committee"])
    other = signup(client, "03009990001", shop_name="Other Shop")
    assert other.get("/api/v1/parties/tags").json() == []


def test_old_stock_from_a_person_is_only_a_mark(owner, cat):
    p = _person(owner)
    body = {
        "imei1": IMEI,
        "brand_id": cat["brand"]["id"],
        "model_id": cat["model"]["id"],
        "condition": "box_pack",
        "pta_status": "pta_approved",
        "warranty_months": 0,
        "cost_price": 20000,
        "party_id": p["id"],
    }
    r = owner.post("/api/v1/devices/opening-stock", json=body)
    assert r.status_code == 201, r.text
    dev = r.json()

    # shown as where it came from, and found under that person in the stock list
    rows = owner.get("/api/v1/devices", params={"supplier_id": p["id"]}).json()
    assert [d["id"] for d in rows] == [dev["id"]]
    assert rows[0]["source_party_name"] == "Ali Traders"

    # the person's balance does not move; the books are stock against capital
    assert owner.get(f"/api/v1/parties/{p['id']}").json()["balance"] == "0.00"
    tb = owner.get("/api/v1/reports/trial-balance").json()
    assert tb["balanced"] is True
    bs = owner.get("/api/v1/reports/balance-sheet").json()
    assert next(r["amount"] for r in bs["assets"] if r["key"] == "inventory") == "20000.00"
    e = owner.get("/api/v1/devices/opening-stock/entries").json()
    assert e["totals"]["entries"] == 1

    # a person of another shop is refused
    body["imei1"] = "356938035643809"
    body["party_id"] = "00000000-0000-0000-0000-000000000001"
    assert owner.post("/api/v1/devices/opening-stock", json=body).status_code == 404


def test_old_stock_from_a_person_on_the_by_dealer_screen(owner, cat):
    p = _person(owner)
    body = {
        "imei1": IMEI,
        "brand_id": cat["brand"]["id"],
        "model_id": cat["model"]["id"],
        "condition": "box_pack",
        "pta_status": "pta_approved",
        "warranty_months": 0,
        "cost_price": 20000,
        "party_id": p["id"],
    }
    dev = owner.post("/api/v1/devices/opening-stock", json=body).json()

    def row():
        rows = owner.get("/api/v1/stock-hub/parties").json()
        return next((r for r in rows if r["party_id"] == p["id"]), None)

    r = row()
    assert r is not None
    assert (r["in_shop"], r["old_units"], r["sold"]) == (1, 1, 0)
    assert r["cost"] == "20000.00" and r["billed"] == "0.00"  # no bill, nothing billed
    assert r["balance"] == "0.00"

    # an entry taken back is no longer shown
    x = owner.post(f"/api/v1/devices/{dev['id']}/cancel-opening", json={"reason": "typed twice"})
    assert x.status_code == 200, x.text
    assert row() is None or (row()["in_shop"], row()["old_units"]) == (0, 0)
