"""ADR-169: partners are a mark on an expense — who spent what for the shop, who took what — with
a ledger per partner. The shop's books are the same with or without the mark."""

from app.modules.expenses.service import seed_categories
from tests.conftest import login


def _cats(db, owner):
    seed_categories(db)
    db.commit()
    return {c["key"]: c["id"] for c in owner.get("/api/v1/expenses/categories").json()}


def _partner(owner, name, share=None):
    r = owner.post("/api/v1/partners", json={"name": name, "share_pct": share})
    assert r.status_code == 201, r.text
    return r.json()


def _spend(owner, cat, amount, partner=None, **kw):
    r = owner.post(
        "/api/v1/expenses", json={"category_id": cat, "amount": amount, "partner_id": partner, **kw}
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_who_spent_and_who_took(owner, db, client):
    cats = _cats(db, owner)
    # a shop without partners: nothing to pick, an expense as before
    assert owner.get("/api/v1/partners").json() == []
    plain = _spend(owner, cats["tea"], 100)
    assert plain["partner_id"] is None and plain["partner_name"] is None
    before = owner.get("/api/v1/reports/trial-balance").json()

    ali = _partner(owner, "Ali", 60)
    bilal = _partner(owner, "Bilal", 40)
    assert (
        owner.post("/api/v1/partners", json={"name": "ali"}).json()["error"]["code"]
        == "partner_exists"
    )
    assert (
        owner.post("/api/v1/partners", json={"name": "Third", "share_pct": 10}).json()["error"][
            "code"
        ]
        == "share_over_100"
    )

    e1 = _spend(owner, cats["tea"], 300, ali["id"], description="tea for the week")
    assert e1["partner_name"] == "Ali"
    _spend(owner, cats["rent"], 2000, bilal["id"])
    _spend(owner, cats["owner_drawing"], 6000, ali["id"])
    _spend(owner, cats["owner_drawing"], 1000, bilal["id"])

    s = owner.get("/api/v1/partners/summary").json()
    by = {p["name"]: p for p in s["partners"]}
    assert (by["Ali"]["spent"], by["Ali"]["took"], by["Ali"]["total"], by["Ali"]["count"]) == (
        "300.00",
        "6000.00",
        "6300.00",
        2,
    )
    assert (by["Bilal"]["spent"], by["Bilal"]["took"]) == ("2000.00", "1000.00")
    # by the agreed shares of the 7,000 taken: Ali 4,200, Bilal 2,800
    assert s["shares_agreed"] is True
    assert (by["Ali"]["fair_took"], by["Ali"]["took_over"]) == ("4200.00", "1800.00")
    assert (by["Bilal"]["fair_took"], by["Bilal"]["took_over"]) == ("2800.00", "-1800.00")
    assert s["unmarked"]["spent"] == "100.00" and s["totals"]["total"] == "9300.00"
    assert by["Ali"]["by_category"][0]["key"] == "tea" and len(by["Ali"]["months"]) == 1

    led = owner.get(f"/api/v1/partners/{ali['id']}/ledger").json()
    assert [(r["kind"], r["amount"], r["spent_so_far"], r["took_so_far"]) for r in led["rows"]] == [
        ("spent", "300.00", "300.00", "0.00"),
        ("took", "6000.00", "300.00", "6000.00"),
    ]
    assert led["rows"][0]["description"] == "tea for the week" and led["total"] == "6300.00"
    assert [
        e["no"] for e in owner.get("/api/v1/expenses", params={"partner_id": ali["id"]}).json()
    ] == [led["rows"][1]["no"], led["rows"][0]["no"]]

    # the mark is not a posting: the books differ from before only by the new expenses
    tb = owner.get("/api/v1/reports/trial-balance").json()
    assert tb["balanced"] is True and before["balanced"] is True

    # a corrected expense keeps its partner; a deleted one leaves the ledger
    fixed = owner.put(
        f"/api/v1/expenses/{e1['id']}",
        json={"category_id": cats["tea"], "amount": 350, "partner_id": ali["id"]},
    ).json()
    assert fixed["partner_name"] == "Ali"
    assert owner.get(f"/api/v1/partners/{ali['id']}/ledger").json()["spent"] == "350.00"
    assert (
        owner.post(
            f"/api/v1/expenses/{fixed['id']}/void", json={"reason": "not an expense"}
        ).status_code
        == 200
    )
    assert owner.get(f"/api/v1/partners/{ali['id']}/ledger").json()["spent"] == "0.00"

    # dates narrow it; the file holds the ledger
    assert (
        owner.get("/api/v1/partners/summary", params={"date_to": "2000-01-01"}).json()["totals"][
            "count"
        ]
        == 0
    )
    csv = owner.get(f"/api/v1/exports/partners/{ali['id']}/ledger", params={"format": "csv"}).text
    assert "Took for himself" in csv and "6000" in csv
    assert (
        owner.get(
            f"/api/v1/exports/partners/{ali['id']}/ledger", params={"format": "pdf"}
        ).status_code
        == 200
    )

    # a partner with history is archived (his ledger stays), one without is deleted
    assert owner.delete(f"/api/v1/partners/{ali['id']}").json()["result"] == "archive"
    assert [p["name"] for p in owner.get("/api/v1/partners").json()] == ["Bilal"]
    assert owner.get(f"/api/v1/partners/{ali['id']}/ledger").json()["took"] == "6000.00"
    spare = _partner(owner, "Spare")
    assert owner.delete(f"/api/v1/partners/{spare['id']}").json()["result"] == "delete"

    # a salesman: may not manage partners or read the ledgers
    owner.post(
        "/api/v1/staff",
        json={"name": "Sales", "phone": "03451112288", "password": "secret123", "role": "salesman"},
    )
    s2 = login(client, "03451112288")
    assert s2.post("/api/v1/partners", json={"name": "X Y"}).status_code == 403
    assert s2.get("/api/v1/partners/summary").status_code == 403
    assert s2.get(f"/api/v1/partners/{bilal['id']}/ledger").status_code == 403


def test_another_shops_partner_is_not_ours(owner, other_owner, db):
    cats = _cats(db, owner)
    theirs = _partner(other_owner, "Stranger")
    r = owner.post(
        "/api/v1/expenses",
        json={"category_id": cats["tea"], "amount": 50, "partner_id": theirs["id"]},
    )
    assert r.status_code == 404 and r.json()["error"]["code"] == "partner_not_found"
    assert owner.get(f"/api/v1/partners/{theirs['id']}/ledger").status_code == 404
    assert owner.patch(f"/api/v1/partners/{theirs['id']}", json={"name": "Mine"}).status_code == 404
    assert owner.get("/api/v1/partners/summary").json()["partners"] == []
