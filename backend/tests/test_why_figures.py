"""ADR-178: a minus on the home screen is explained in steps that add up to exactly the card's
figure, and the facts say whether it is a loss at all."""

from decimal import Decimal as D

from app.core.clock import today as shop_today
from app.modules.expenses.service import seed_categories
from tests.conftest import login
from tests.test_returns_audit import A, B, C, _buy, _customer, _sell, _supplier

W = "/api/v1/reports/why"


def _why(owner, figure, **kw):
    r = owner.get(W, params={"figure": figure, **kw})
    assert r.status_code == 200, r.text
    d = r.json()
    assert sum(D(s["amount"]) for s in d["steps"]) == D(d["amount"])  # nothing left unexplained
    return d, {s["key"]: D(s["amount"]) for s in d["steps"]}


def _cards(owner):
    day = owner.get("/api/v1/reports/day").json()
    dash = owner.get("/api/v1/reports/dashboard").json()
    return D(day["profit"]), D(day["cash_net"]), D(dash["cash_in_hand"])


def test_every_step_adds_up_to_the_card(owner, client, db, cat):
    seed_categories(db)
    db.commit()
    cats = {c["key"]: c["id"] for c in owner.get("/api/v1/expenses/categories").json()}
    sup, cust = _supplier(owner), _customer(owner)
    p = _buy(owner, cat, sup, [A, B], cost=65000)  # 130,000 paid on the spot, no opening cash
    d1, d2 = (ln["device_id"] for ln in p["lines"])
    gone = _buy(owner, cat, sup, [C], cost=10000)
    assert (
        owner.post(f"/api/v1/purchases/{gone['id']}/void", json={"reason": "twice"}).status_code
        == 200
    )
    _sell(owner, cust, [d1], price=70000, paid=20000)
    r = owner.post(  # 5,000 under its cost, said by the owner
        "/api/v1/sales",
        json={
            "party_id": cust["id"],
            "devices": [{"device_id": d2, "price": 60000}],
            "paid": 60000,
            "below_cost_ok": True,
        },
    )
    assert r.status_code == 201, r.text
    r = owner.post("/api/v1/expenses", json={"category_id": cats["rent"], "amount": 40000})
    assert r.status_code == 201
    r = owner.post("/api/v1/expenses", json={"category_id": cats["owner_drawing"], "amount": 1000})
    assert r.status_code == 201
    r = owner.post(
        "/api/v1/payments", json={"party_id": cust["id"], "direction": "in", "amount": 7000}
    )
    assert r.status_code == 201
    profit, in_hand, cash = _cards(owner)

    w, s = _why(owner, "profit")
    assert D(w["amount"]) == profit == -40000
    assert s == {"net_sales": 130000, "cogs": -130000, "shop_expenses": -40000}
    assert D(w["margin"]) == 0
    assert [(e["key"], D(e["amount"])) for e in w["expenses"]] == [
        ("rent", 40000)
    ]  # not the drawing
    assert w["losses_count"] == 1 and D(w["losses_total"]) == 5000
    assert D(w["losses"][0]["cost"]) == 65000 and w["losses"][0]["device_id"] == d2

    w, s = _why(owner, "in_hand")
    assert D(w["amount"]) == in_hand == -84000
    # the deleted purchase and its reversal meet: it is not a reason
    assert s == {"sales": 80000, "received": 7000, "stock": -130000, "expenses": -41000}
    assert [D(b["amount"]) for b in w["biggest"]][:2] == [130000, 40000]
    assert w["biggest"][0]["document_id"] == p["id"]

    w, s = _why(owner, "cash_bank")
    assert D(w["amount"]) == cash == -84000
    assert s["opening"] == 0  # said, because it is the answer: nobody wrote the first day's money
    assert D(w["accounts"][0]["balance"]) == -84000
    # what the shop has and owes: 43,000 to get, nothing in stock — and a real loss of 40,000
    pos = {k: D(v) for k, v in w["position"].items()}
    assert (pos["cash"], pos["to_get"], pos["stock"], pos["to_give"]) == (-84000, 43000, 0, 0)
    assert pos["net"] == pos["cash"] + pos["to_get"] + pos["stock"] - pos["to_give"] + pos["other"]
    assert pos["profit_ever"] == -40000

    # the opening money written: the card and its explanation move together
    acc = w["accounts"][0]["id"]
    r = owner.patch(f"/api/v1/ledger/accounts/{acc}", json={"opening_balance": 200000})
    assert r.status_code == 200, r.text
    w, s = _why(owner, "cash_bank")
    assert s["opening"] == 200000 and D(w["amount"]) == _cards(owner)[2] == 116000


def test_a_minus_that_is_not_a_loss(owner, cat):
    """stock bought with money nobody wrote down: cash below zero, the shop is not losing"""
    _buy(owner, cat, _supplier(owner), [A], cost=65000)
    w, _ = _why(owner, "cash_bank")
    assert D(w["amount"]) == -65000
    assert D(w["position"]["stock"]) == 65000 and D(w["position"]["net"]) == 0
    assert D(w["position"]["profit_ever"]) == 0
    w, s = _why(owner, "profit")
    assert D(w["amount"]) == 0 and s == {}


def test_who_may_ask(owner, other_owner, client, cat):
    _buy(owner, cat, _supplier(owner), [A], cost=65000)
    owner.post(
        "/api/v1/staff",
        json={"name": "Sales", "phone": "03451112299", "password": "secret123", "role": "salesman"},
    )
    assert login(client, "03451112299").get(W, params={"figure": "in_hand"}).status_code == 403
    assert D(other_owner.get(W, params={"figure": "cash_bank"}).json()["amount"]) == 0
    assert owner.get(W, params={"figure": "sales"}).status_code == 422
    # the eye on profit / the khata: what it hides is left out here too
    hide = {"X-Hide": "profit"}
    assert owner.get(W, params={"figure": "profit"}, headers=hide).status_code == 403
    r = owner.get(W, params={"figure": "cash_bank"}, headers=hide).json()
    assert r["position"]["profit_ever"] is None
    r = owner.get(W, params={"figure": "cash_bank"}, headers={"X-Hide": "ledger"}).json()
    assert r["position"] is None
    day = shop_today().isoformat()
    bad = {"figure": "in_hand", "date_from": day, "date_to": "2020-01-01"}
    assert owner.get(W, params=bad).status_code == 422
