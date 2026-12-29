"""ADR-179: whose salary it is, what a staff member spent from his own pocket (the shop owes him; no
cash moves until it is given back), his claim waiting for the owner, and PTA tax on a phone."""

from decimal import Decimal as D

import pytest

from app.modules.expenses.service import seed_categories
from tests.conftest import login
from tests.test_returns_audit import A, B, _books, _buy, _cash, _profit, _supplier

E = "/api/v1/expenses"


@pytest.fixture()
def cats(db, owner):
    seed_categories(db)
    db.commit()
    return {c["key"]: c["id"] for c in owner.get(f"{E}/categories").json()}


@pytest.fixture()
def ali(client, owner):
    r = owner.post(
        "/api/v1/staff",
        json={"name": "Ali", "phone": "03451112299", "password": "secret123", "role": "salesman"},
    )
    assert r.status_code == 201, r.text
    return login(client, "03451112299")


def _people(owner):
    return {p["name"]: p for p in owner.get(f"{E}/staff").json()}


def _spend(owner, cat, amount, **kw):
    r = owner.post(E, json={"category_id": cat, "amount": amount, **kw})
    assert r.status_code == 201, r.text
    return r.json()


def test_whose_salary_and_a_helper_added_on_the_spot(owner, other_owner, ali, cats):
    ref = _people(owner)["Ali"]["ref"]
    assert set(_people(owner)) == {"Ali"}  # the owner is not his own staff
    e = _spend(owner, cats["salary"], 30000, staff=ref)
    assert e["staff_name"] == "Ali" and e["staff"] == ref and e["paid_by"] is None
    assert _cash(owner) == -30000

    # a helper with no login, named while his salary is being written
    r = owner.post(f"{E}/staff", json={"name": "Chota Bilal"})
    assert r.status_code == 201, r.text
    helper = r.json()
    assert helper["role"] is None and helper["ref"].startswith("party:")
    again = owner.post(f"{E}/staff", json={"name": " chota  bilal "})
    assert again.json()["error"]["code"] == "staff_exists"
    e = _spend(owner, cats["advance"], 2000, staff=helper["ref"])
    assert e["party_name"] == "Chota Bilal" and e["staff"] == helper["ref"]
    now = _people(owner)
    assert D(now["Ali"]["given_this_month"]) == 30000
    assert D(now["Chota Bilal"]["given_this_month"]) == 2000 and D(now["Chota Bilal"]["owed"]) == 0

    # another shop's people are nobody here, and a salesman does not see the list
    bad = other_owner.post(E, json={"category_id": cats["salary"], "amount": 5, "staff": ref})
    assert bad.status_code == 404
    assert ali.get(f"{E}/staff").status_code == 403


def test_spent_from_his_own_pocket_and_given_back(owner, ali, cats):
    ref = _people(owner)["Ali"]["ref"]
    cash, profit = _cash(owner), _profit(owner)
    e = _spend(owner, cats["tea"], 500, paid_by=ref, description="chai for guests")
    assert e["paid_by"] == ref and e["paid_by_name"] == "Ali"
    # it is the shop's expense, but no cash of the shop moved: the shop owes him
    assert _cash(owner) == cash and _profit(owner) == profit - 500
    me = _people(owner)["Ali"]
    assert D(me["owed"]) == 500
    assert owner.get(f"/api/v1/parties/{me['party_id']}").json()["kinds"] == ["staff"]
    st = owner.get(f"/api/v1/parties/{me['party_id']}/khata")
    assert st.status_code == 200, st.text

    # corrected to 600, still his; then given back like any payment
    r = owner.put(
        f"{E}/{e['id']}", json={"category_id": cats["tea"], "amount": 600, "paid_by": ref}
    )
    assert r.status_code == 200, r.text
    assert D(_people(owner)["Ali"]["owed"]) == 600 and _cash(owner) == cash
    r = owner.post(
        "/api/v1/payments", json={"party_id": me["party_id"], "direction": "out", "amount": 600}
    )
    assert r.status_code == 201, r.text
    assert D(_people(owner)["Ali"]["owed"]) == 0 and _cash(owner) == cash - 600
    assert _profit(owner) == profit - 600  # giving it back is not a second expense
    _books(owner)

    # deleted: his khata and the profit come back, the cash he was given stays given
    assert (
        owner.post(f"{E}/{r_id(owner)}/void", json={"reason": "not for the shop"}).status_code
        == 200
    )
    assert _profit(owner) == profit
    assert D(owner.get(f"/api/v1/parties/{me['party_id']}").json()["balance"]) == 600


def r_id(owner) -> str:
    return next(x["id"] for x in owner.get(E).json() if x["status"] != "voided")


def test_the_owners_own_money_is_not_owed_to_staff(owner, cats):
    uid = owner.get("/api/v1/staff").json()[0]["id"]
    r = owner.post(E, json={"category_id": cats["tea"], "amount": 5, "paid_by": f"user:{uid}"})
    assert r.json()["error"]["code"] == "owner_is_not_staff"
    assert (
        owner.post(f"{E}/claims", json={"category_id": cats["tea"], "amount": 5}).status_code == 422
    )


def test_a_claim_waits_for_the_owner(owner, other_owner, ali, cats):
    cash, profit = _cash(owner), _profit(owner)
    body = {"category_id": cats["transport"], "amount": 350, "description": "rickshaw"}
    c = ali.post(f"{E}/claims", json=body).json()
    assert c["status"] == "pending" and c["staff_name"] == "Ali"
    # a request only: nothing is posted, nothing is an expense
    assert _profit(owner) == profit and owner.get(E).json() == []
    mine = ali.get(f"{E}/claims/mine").json()
    assert D(mine["waiting"]) == 350 and D(mine["owed"]) == 0
    assert ali.post(E, json=body).status_code == 403  # still not his to post
    assert ali.get(f"{E}/claims").status_code == 403
    url = f"{E}/claims/{c['id']}/decide"
    assert ali.post(url, json={"accept": True}).status_code == 403
    assert other_owner.post(url, json={"accept": True}).status_code == 404
    bad = ali.post(f"{E}/claims", json={**body, "category_id": cats["salary"]})
    assert bad.json()["error"]["code"] == "claim_category"

    assert [x["id"] for x in owner.get(f"{E}/claims").json()] == [c["id"]]
    r = owner.post(url, json={"accept": True})
    assert r.status_code == 200 and r.json()["expense_no"]
    assert owner.post(url, json={"accept": True}).json()["error"]["code"] == "claim_decided"
    mine = ali.get(f"{E}/claims/mine").json()
    assert mine["rows"][0]["status"] == "accepted" and D(mine["owed"]) == 350
    assert _profit(owner) == profit - 350 and _cash(owner) == cash

    # refused with a reason; and one written wrongly is taken back by himself
    c2 = ali.post(f"{E}/claims", json={**body, "amount": 9000}).json()
    r = owner.post(
        f"{E}/claims/{c2['id']}/decide", json={"accept": False, "reason": "not for the shop"}
    )
    assert r.json()["status"] == "rejected" and r.json()["reason"] == "not for the shop"
    c3 = ali.post(f"{E}/claims", json=body).json()
    # ADR-208: while it waits he corrects it himself; nobody else can, an answered one cannot
    fix = {**body, "amount": 300, "description": "rickshaw back"}
    r3 = ali.patch(f"{E}/claims/{c3['id']}", json=fix)
    assert r3.status_code == 200 and D(r3.json()["amount"]) == 300
    assert r3.json()["description"] == "rickshaw back" and r3.json()["status"] == "pending"
    assert owner.patch(f"{E}/claims/{c3['id']}", json=fix).status_code == 404
    assert ali.patch(f"{E}/claims/{c['id']}", json=fix).json()["error"]["code"] == "claim_decided"
    assert _profit(owner) == profit - 350  # a correction posts nothing
    assert ali.delete(f"{E}/claims/{c3['id']}").status_code == 204
    assert ali.delete(f"{E}/claims/{c['id']}").json()["error"]["code"] == "claim_decided"
    assert _profit(owner) == profit - 350 and owner.get(f"{E}/claims").json() == []

    # the accepted expense deleted later: he sees it
    assert owner.post(f"{E}/{r_id(owner)}/void", json={"reason": "twice"}).status_code == 200
    mine = ali.get(f"{E}/claims/mine").json()
    assert "deleted" in {x["status"] for x in mine["rows"]} and D(mine["owed"]) == 0


def test_a_person_deleted_with_everything_takes_his_spending(owner, ali, cats):
    ref = _people(owner)["Ali"]["ref"]
    _spend(owner, cats["tea"], 500, paid_by=ref)
    pid = _people(owner)["Ali"]["party_id"]
    r = owner.post(
        f"/api/v1/delete-check/force/party/{pid}", json={"reason": "wrong", "confirm": True}
    )
    assert r.status_code == 200, r.text
    assert all(x["status"] == "voided" for x in owner.get(E).json())
    _books(owner)


def test_pta_tax_and_a_category_of_the_shops_own_on_a_phone(owner, cat, cats):
    dev = _buy(owner, cat, _supplier(owner), [A], cost=65000)["lines"][0]["device_id"]
    url = f"/api/v1/devices/{dev}"
    assert owner.patch(url, json={"pta_status": "non_pta"}).json()["pta_status"] == "non_pta"
    assert owner.get(url).json()["pta_tax_paid"] is None
    r = owner.post(
        f"{url}/expenses", json={"amount": 12000, "kind": "pta_tax", "pta_approved": True}
    )
    assert r.status_code == 201, r.text
    tax = r.json()["group_id"]
    d = owner.get(url).json()
    assert d["cost_price"] == "77000.00"
    assert d["pta_tax_paid"] is True and d["pta_status"] == "pta_approved"

    # a category the shop added itself — the same list as the expenses page
    assert owner.post(f"{url}/expenses", json={"amount": 10, "kind": "polish"}).status_code == 422
    c = owner.post(f"{E}/categories", json={"name": "Polish"}).json()
    assert owner.post(f"{url}/expenses", json={"amount": 300, "kind": c["key"]}).status_code == 201
    costs = owner.get(f"{url}/money").json()["costs"]
    assert [(x["kind"], x["label"]) for x in costs] == [
        ("pta_tax", "PTA tax"),
        ("polish", "Polish"),
    ]

    # typed by mistake: the cost and the phone's own facts go back to what they were
    r = owner.post(f"{url}/expenses/{tax}/undo", json={"reason": "wrong phone"})
    assert r.status_code == 200, r.text
    d = owner.get(url).json()
    assert d["cost_price"] == "65300.00"
    assert d["pta_tax_paid"] is None and d["pta_status"] == "non_pta"
    _books(owner)


def test_tax_paid_said_at_the_purchase(owner, cat):
    from tests.test_purchases import _dev

    sup = _supplier(owner)
    r = owner.post(
        "/api/v1/purchases",
        json={
            "kind": "supplier",
            "party_id": sup["id"],
            "devices": [{"device": {**_dev(cat, B), "pta_tax_paid": True}, "cost": 50000}],
            "paid": 0,
        },
    )
    assert r.status_code == 201, r.text
    d = owner.get(f"/api/v1/devices/{r.json()['lines'][0]['device_id']}").json()
    assert d["pta_tax_paid"] is True and d["cost_price"] == "50000.00"  # a mark: no money in it
