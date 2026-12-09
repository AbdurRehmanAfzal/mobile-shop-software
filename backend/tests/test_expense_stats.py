"""ADR-173: an expense divided between partners, the expenses' figures, and a category of the
shop's own. The division is a mark: the shop's books are the same with or without it."""

import datetime as dt

from app.core.clock import today as shop_today
from app.modules.expenses.service import seed_categories
from tests.conftest import login

E = "/api/v1/expenses"


def _cats(db, owner):
    seed_categories(db)
    db.commit()
    return {c["key"]: c["id"] for c in owner.get(f"{E}/categories").json()}


def _partner(owner, name, share=None):
    r = owner.post("/api/v1/partners", json={"name": name, "share_pct": share})
    assert r.status_code == 201, r.text
    return r.json()


def _spend(owner, cat, amount, **kw):
    r = owner.post(E, json={"category_id": cat, "amount": amount, **kw})
    assert r.status_code == 201, r.text
    return r.json()


def test_an_expense_divided_between_partners(owner, db):
    cats = _cats(db, owner)
    ali, bilal = _partner(owner, "Ali"), _partner(owner, "Bilal")
    plain = _spend(owner, cats["rent"], 50000)
    before = owner.get("/api/v1/reports/trial-balance").json()
    cash = owner.get("/api/v1/ledger/accounts").json()[0]["balance"]
    owner.post(f"{E}/{plain['id']}/void", json={"reason": "entered again, divided"})

    def split(a, b, amount=50000, **kw):
        return owner.post(
            E,
            json={
                "category_id": cats["rent"],
                "amount": amount,
                "shares": [
                    {"partner_id": ali["id"], "amount": a},
                    {"partner_id": bilal["id"], "amount": b},
                ],
                **kw,
            },
        )

    # the parts must add up to the amount, each above zero, a partner once, of this shop
    assert split(30000, 10000).json()["error"]["code"] == "shares_total"
    assert split(50000, 0).status_code == 422
    twice = owner.post(
        E,
        json={
            "category_id": cats["rent"],
            "amount": 100,
            "shares": [{"partner_id": ali["id"], "amount": 50}] * 2,
        },
    )
    assert twice.json()["error"]["code"] == "share_twice"

    r = split(30000, 20000)
    assert r.status_code == 201, r.text
    e = r.json()
    assert e["partner_id"] is None
    assert [(s["partner_name"], s["amount"]) for s in e["shares"]] == [
        ("Ali", "30000.00"),
        ("Bilal", "20000.00"),
    ]
    # the books: exactly what the undivided expense did — the whole amount from the cash account
    after = owner.get("/api/v1/reports/trial-balance").json()
    assert after["balanced"] is True
    assert owner.get("/api/v1/ledger/accounts").json()[0]["balance"] == cash
    assert after["rows"] == before["rows"]  # every account stands where it stood

    # each partner's figures hold his part
    s = owner.get("/api/v1/partners/summary").json()
    by = {p["name"]: p for p in s["partners"]}
    assert (by["Ali"]["spent"], by["Bilal"]["spent"]) == ("30000.00", "20000.00")
    assert s["totals"]["spent"] == "50000.00" and s["unmarked"]["spent"] == "0.00"
    led = owner.get(f"/api/v1/partners/{ali['id']}/ledger").json()
    assert [(x["amount"], x["whole"]) for x in led["rows"]] == [("30000.00", "50000.00")]
    assert led["spent"] == "30000.00"
    # the list filtered by a partner finds the divided expense too
    assert [x["id"] for x in owner.get(f"{E}?partner_id={bilal['id']}").json()] == [e["id"]]

    # one part for the whole amount is just that partner
    one = owner.post(
        E,
        json={
            "category_id": cats["tea"],
            "amount": 200,
            "shares": [{"partner_id": ali["id"], "amount": 200}],
        },
    ).json()
    assert one["partner_id"] == ali["id"] and one["shares"] == []

    # corrected: the old one is cancelled with its parts, the new one carries the new parts
    fixed = owner.put(
        f"{E}/{e['id']}",
        json={
            "category_id": cats["rent"],
            "amount": 50000,
            "shares": [
                {"partner_id": ali["id"], "amount": 25000},
                {"partner_id": bilal["id"], "amount": 25000},
            ],
        },
    )
    assert fixed.status_code == 200, fixed.text
    by = {p["name"]: p for p in owner.get("/api/v1/partners/summary").json()["partners"]}
    assert (by["Ali"]["spent"], by["Bilal"]["spent"]) == ("25200.00", "25000.00")
    assert owner.get("/api/v1/reports/trial-balance").json()["balanced"] is True
    # a partner with a part cannot be deleted, only archived
    assert owner.delete(f"/api/v1/partners/{bilal['id']}").status_code == 200
    assert any(
        p["name"] == "Bilal" and not p["is_active"]
        for p in owner.get("/api/v1/partners?everyone=true").json()
    )


def test_the_figures(owner, other_owner, db, client):
    cats = _cats(db, owner)
    ali, bilal = _partner(owner, "Ali"), _partner(owner, "Bilal")
    today = shop_today()
    yesterday = today - dt.timedelta(days=1)
    old = (today.replace(day=1) - dt.timedelta(days=3)).isoformat()  # last month

    _spend(owner, cats["tea"], 300, partner_id=ali["id"])
    _spend(owner, cats["tea"], 200)
    _spend(
        owner,
        cats["rent"],
        50000,
        shares=[
            {"partner_id": ali["id"], "amount": 30000},
            {"partner_id": bilal["id"], "amount": 20000},
        ],
    )
    _spend(owner, cats["electricity"], 4000, date=yesterday.isoformat(), partner_id=bilal["id"])
    _spend(owner, cats["owner_drawing"], 7000, partner_id=ali["id"])
    _spend(owner, cats["transport"], 900, date=old)
    gone = _spend(owner, cats["tea"], 99999)
    owner.post(f"{E}/{gone['id']}/void", json={"reason": "typed wrongly"})
    _spend(
        other_owner,
        {c["key"]: c["id"] for c in other_owner.get(f"{E}/categories").json()}["tea"],
        5555,
    )

    far = (today - dt.timedelta(days=45)).isoformat()
    s = owner.get(f"{E}/stats?date_from={far}&date_to={today.isoformat()}").json()
    # spent for the shop apart from what a partner took; a cancelled one and another shop's never
    assert s["spent"] == "55400.00" and s["took"] == "7000.00" and s["count"] == 6
    assert s["days"] == 46 and s["per_day"] == "1204.35"
    assert [(c["key"], c["amount"], c["count"]) for c in s["by_category"]] == [
        ("rent", "50000.00", 1),
        ("electricity", "4000.00", 1),
        ("transport", "900.00", 1),
        ("tea", "500.00", 2),
    ]
    assert s["by_category"][0]["pct"] == "90.3"
    assert [(p["name"], p["spent"], p["took"]) for p in s["by_partner"]] == [
        ("Ali", "30300.00", "7000.00"),
        ("Bilal", "24000.00", "0.00"),
        (None, "1100.00", "0.00"),
    ]
    assert s["top_day"]["date"] == today.isoformat() and s["top_day"]["amount"] == "50500.00"
    assert [b["amount"] for b in s["biggest"]][:3] == ["50000.00", "4000.00", "900.00"]
    assert sum(float(d["amount"]) for d in s["by_day"]) == 55400.0
    assert sum(float(m["amount"]) for m in s["by_month"]) == 55400.0

    q = s["quick"]
    assert q["today"] == {"spent": "50500.00", "took": "7000.00", "count": 4}
    assert q["yesterday"]["spent"] == "4000.00"
    if yesterday.month == today.month:
        assert q["this_month"]["spent"] == "54500.00"
    assert q["last_month"]["spent"] in ("900.00", "4900.00")

    # no dates: this month up to today
    d = owner.get(f"{E}/stats").json()
    assert d["date_from"] == today.replace(day=1).isoformat() and d["date_to"] == today.isoformat()

    # one category; one partner (his parts only); what nobody was marked on
    c = owner.get(f"{E}/stats?date_from={far}&category_id={cats['tea']}").json()
    assert c["spent"] == "500.00" and [x["key"] for x in c["by_category"]] == ["tea"]
    a = owner.get(f"{E}/stats?date_from={far}&partner_id={ali['id']}").json()
    assert a["spent"] == "30300.00" and a["took"] == "7000.00"
    assert (a["biggest"][0]["amount"], a["biggest"][0]["divided"], a["biggest"][0]["whole"]) == (
        "30000.00",
        True,
        "50000.00",
    )
    assert [(x["key"], x["amount"]) for x in a["by_category"]] == [
        ("rent", "30000.00"),
        ("tea", "300.00"),
    ]
    n = owner.get(f"{E}/stats?date_from={far}&unmarked=true").json()
    assert n["spent"] == "1100.00"

    # the trial balance's expense total is the same money
    assert owner.get("/api/v1/reports/trial-balance").json()["balanced"] is True

    # a salesman has no reports; another shop sees only its own
    owner.post(
        "/api/v1/staff",
        json={"name": "Sales", "phone": "03451112299", "password": "secret123", "role": "salesman"},
    )
    assert login(client, "03451112299").get(f"{E}/stats").status_code == 403
    assert other_owner.get(f"{E}/stats?date_from={far}").json()["spent"] == "5555.00"


def test_a_category_of_the_shops_own(owner, other_owner, db):
    cats = _cats(db, owner)
    r = owner.post(f"{E}/categories", json={"name": "Shop cleaning"})
    assert r.status_code == 201, r.text
    mine = r.json()
    assert mine["is_global"] is False
    assert (
        owner.post(f"{E}/categories", json={"name": "shop cleaning"}).json()["error"]["code"]
        == "category_exists"
    )
    assert all(c["id"] != mine["id"] for c in other_owner.get(f"{E}/categories").json())

    _spend(owner, mine["id"], 800)
    s = owner.get(f"{E}/stats").json()
    assert [(c["name"], c["amount"]) for c in s["by_category"]] == [("Shop cleaning", "800.00")]
    r = owner.patch(f"{E}/categories/{mine['id']}", json={"name": "Cleaning"})
    assert r.status_code == 200 and r.json()["name"] == "Cleaning"
    assert owner.get(f"{E}/stats").json()["by_category"][0]["name"] == "Cleaning"
    # used, so it is put away, not erased: old entries keep it, new ones cannot pick it
    assert owner.delete(f"{E}/categories/{mine['id']}").status_code == 200
    assert all(c["id"] != mine["id"] for c in owner.get(f"{E}/categories").json())
    assert owner.get(f"{E}/stats").json()["by_category"][0]["name"] == "Cleaning"
    # a built-in one cannot be changed
    assert (
        owner.patch(f"{E}/categories/{cats['rent']}", json={"name": "X"}).json()["error"]["code"]
        == "category_builtin"
    )
