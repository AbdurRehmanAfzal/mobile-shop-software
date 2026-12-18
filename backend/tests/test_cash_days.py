"""ADR-188: cash and bank day by day — the books do not move by a count or a notebook, a day's
opening + in − out is always the next line, and an old due leaves the cash without touching the
khata."""

import datetime as dt
from decimal import Decimal as D

from app.core.clock import today as shop_today
from tests.conftest import login
from tests.test_purchases import _party

C = "/api/v1/cash-days"
L = "/api/v1/ledger"
TODAY = shop_today()


def _day(n: int) -> str:
    return (TODAY + dt.timedelta(days=n)).isoformat()


def _cash(c) -> dict:
    return next(a for a in c.get(f"{L}/accounts").json() if a["is_default"])


def _bank(c, name="UBL", **kw) -> dict:
    r = c.post(f"{L}/accounts", json={"kind": "bank", "name": name, **kw})
    assert r.status_code == 201, r.text
    return r.json()


def _pay(c, party, direction, amount, day=0, **kw) -> dict:
    body = {"party_id": party, "direction": direction, "amount": amount, "date": _day(day), **kw}
    r = c.post("/api/v1/payments", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def _sums(x: dict) -> bool:
    return D(x["opening"]) + D(x["cash_in"]) - D(x["cash_out"]) == D(x["expected"])


def _trial(c):
    return c.get("/api/v1/reports/trial-balance").json()


def test_a_day_adds_up_and_its_close_is_the_next_mornings_opening(owner):
    cash, ubl = _cash(owner), _bank(owner)
    ali = _party(owner)["id"]
    r = owner.put(
        f"{C}/opening",
        json={
            "as_of": _day(-3),
            "rows": [
                {"account_id": cash["id"], "amount": 86000},
                {"account_id": ubl["id"], "amount": 6000},
            ],
        },
    )
    assert r.status_code == 200, r.text
    assert r.json()["total"] == "92000.00"
    _pay(owner, ali, "in", 41000, -2)
    _pay(owner, ali, "out", 5000, -1)
    moved = owner.post(
        f"{L}/transfers",
        json={
            "from_account_id": cash["id"],
            "to_account_id": ubl["id"],
            "amount": 2000,
            "date": _day(-1),
        },
    )
    assert moved.status_code == 201

    d = owner.get(C).json()
    days = {x["date"]: x for x in d["days"]}
    assert [x["date"] for x in d["days"]] == [_day(0), _day(-1), _day(-2)]  # newest first
    assert all(_sums(x) and all(_sums(a) for a in x["accounts"]) for x in d["days"])
    assert days[_day(-2)]["opening"] == "92000.00" and days[_day(-2)]["cash_in"] == "41000.00"
    assert days[_day(-1)]["opening"] == days[_day(-2)]["expected"] == "133000.00"
    # a move between the shop's own accounts: on each account, not in the whole
    assert days[_day(-1)]["cash_in"] == "0.00" and days[_day(-1)]["cash_out"] == "5000.00"
    mine = {a["name"]: a for a in days[_day(-1)]["accounts"]}
    assert mine["UBL"]["cash_in"] == "2000.00" and mine["Cash"]["cash_out"] == "7000.00"
    # the totals agree with the accounts' own balances
    assert d["totals"]["expected"] == "128000.00"
    balance = {a["id"]: a["balance"] for a in owner.get(f"{L}/accounts").json()}
    assert {a["account_id"]: a["closing"] for a in d["accounts"]} == balance
    assert d["came_in"] == {"udhaar_back": "41000.00"} and d["went_out"] == {"paid_out": "5000.00"}

    one = owner.get(C, params={"account_id": ubl["id"], "date_from": _day(-1)}).json()
    assert one["totals"]["cash_in"] == "2000.00" and one["came_in"] == {"transfer": "2000.00"}


def test_every_account_is_counted_at_once_and_no_money_moves(owner, other_owner, client):
    cash, ubl = _cash(owner), _bank(owner, opening_balance=6000)
    easy = owner.post(f"{L}/accounts", json={"kind": "easypaisa", "name": "Easypaisa"}).json()
    ali = _party(owner)["id"]
    _pay(owner, ali, "in", 5000)
    before = _trial(owner)
    rows = [
        {"account_id": cash["id"], "counted": 4900},
        {"account_id": ubl["id"], "counted": 6000},
        {"account_id": easy["id"], "counted": 0},
    ]
    r = owner.post(f"{C}/close", json={"rows": rows, "notes": "night"})
    assert r.status_code == 200, r.text
    x = r.json()["day"]
    assert (x["status"], x["counted"], x["difference"]) == ("closed", "10900.00", "-100.00")
    assert _trial(owner) == before
    # one not counted yet: the day is only partly counted
    owner.post(f"{C}/day/{_day(0)}/reopen", json={"reason": "wrong count"})
    x = owner.post(f"{C}/close", json={"rows": rows[:1]}).json()["day"]
    assert x["status"] == "part" and x["difference"] == "-100.00"
    # the same screen counts again, and an entry made afterwards shows that the day changed
    x = owner.post(f"{C}/close", json={"rows": [{**rows[0], "counted": 5000}, rows[1]]}).json()
    assert x["day"]["difference"] == "0.00" and x["day"]["changed"] is False
    _pay(owner, ali, "in", 300)
    x = owner.get(f"{C}/day/{_day(0)}").json()
    assert x["day"]["changed"] is True and x["day"]["difference"] == "-300.00"
    # tomorrow's form starts from last night's count
    acc = owner.get(C).json()["accounts"]
    assert {a["name"]: a["last_count"] for a in acc}["Cash"] == "5000.00"

    # all or none: a stranger's account stops the whole evening
    theirs = _cash(other_owner)
    bad = [{"account_id": easy["id"], "counted": 1}, {"account_id": theirs["id"], "counted": 1}]
    assert owner.post(f"{C}/close", json={"rows": bad}).status_code == 404
    day = owner.get(f"{C}/day/{_day(0)}").json()["day"]
    assert next(a for a in day["accounts"] if a["name"] == "Easypaisa")["counted"] is None
    assert other_owner.get(C).json()["days_closed"] == 0
    assert owner.post(f"{C}/close", json={"date": _day(1), "rows": rows}).status_code == 422

    owner.post(
        "/api/v1/staff",
        json={"name": "Sales", "phone": "03451112288", "password": "secret123", "role": "salesman"},
    )
    man = login(client, "03451112288")
    assert man.get(C).status_code == 403
    assert man.post(f"{C}/close", json={"rows": rows}).status_code == 403


def test_the_notebook_is_a_record_and_never_a_posting(owner, other_owner):
    cash, ubl = _cash(owner), _bank(owner)
    before = _trial(owner)
    url = f"{C}/notebook/{_day(-10)}"
    body = {
        "rows": [
            {"account_id": cash["id"], "opening": 5000, "cash_in": 1, "closing": 6500},
            {"account_id": ubl["id"], "opening": 8000, "closing": 8000},
        ],
        "lines": [
            {"account_id": cash["id"], "dir": "in", "text": "Ali", "amount": 3000},
            {"account_id": cash["id"], "dir": "out", "text": "Rent", "amount": 1000},
        ],
        "notes": "page 12",
    }
    r = owner.put(url, json=body)
    assert r.status_code == 200, r.text
    x = r.json()["day"]
    assert x["status"] == "notebook" and _sums(x)
    # the lines are the detail of the figure, so their sum is the figure; 500 is missing
    assert (x["cash_in"], x["cash_out"], x["counted"]) == ("3000.00", "1000.00", "14500.00")
    assert x["difference"] == "-500.00"
    assert [ln["text"] for ln in r.json()["lines"]] == ["Ali", "Rent"]
    assert _trial(owner) == before and _cash(owner)["balance"] == "0.00"

    d = owner.get(C).json()
    assert d["notebook"] == {"days": 1, "cash_in": "3000.00", "cash_out": "1000.00"}
    assert d["totals"]["cash_in"] == "0.00" and d["days"][-1]["date"] == _day(-10)
    assert owner.get(f"{C}/day/{_day(-9)}").json()["previous"][cash["id"]] == "6500.00"

    # written again = corrected; the account left out is gone from that day
    x = owner.put(url, json={"rows": [{**body["rows"][0], "cash_in": 1500}]}).json()
    assert len(x["day"]["accounts"]) == 1 and x["day"]["difference"] == "0.00" and x["lines"] == []
    assert other_owner.put(url, json=body).status_code == 404
    assert other_owner.post(f"{url}/delete", json={"reason": "not mine"}).status_code == 404
    assert owner.post(f"{url}/delete", json={"reason": "wrong page"}).status_code == 204
    assert owner.get(C).json()["notebook"]["days"] == 0

    # a day the books know is closed, not copied
    _pay(owner, _party(owner)["id"], "in", 100, -4)
    r = owner.put(f"{C}/notebook/{_day(-4)}", json=body)
    assert r.status_code == 409 and r.json()["error"]["code"] == "books_have_day"


def test_the_opening_balance_keeps_its_history(owner):
    cash = _cash(owner)
    owner.patch(f"{L}/accounts/{cash['id']}", json={"name": "Cash", "opening_balance": 86000})
    _bank(owner, "MCB", opening_balance=8000)
    h = owner.get(f"{C}/opening").json()
    assert h["total"] == "94000.00"
    assert [(x["account"], x["before"], x["after"]) for x in h["history"]] == [
        ("MCB", "0.00", "8000.00"),
        ("Cash", "0.00", "86000.00"),
    ]
    assert h["history"][0]["by"]
    # dated after the account's first entry, a report of an earlier day would lose the account
    _pay(owner, _party(owner)["id"], "in", 100, -5)
    r = owner.put(f"{C}/opening", json={"rows": [{"account_id": cash["id"], "amount": 90000}]})
    assert next(a for a in r.json()["accounts"] if a["name"] == "Cash")["as_of"] == _day(-5)
    assert _trial(owner)["balanced"] is True


def test_the_owners_own_money_is_neither_a_sale_nor_profit(owner):
    cash = _cash(owner)
    profit = owner.get("/api/v1/reports/profit-loss").json()["net_profit"]
    r = owner.post(f"{C}/owner-money", json={"account_id": cash["id"], "amount": 20000})
    assert r.status_code == 201 and r.json()["balance"] == "20000.00"
    d = owner.get(C).json()
    assert d["came_in"] == {"owner": "20000.00"}
    assert owner.get("/api/v1/reports/profit-loss").json()["net_profit"] == profit
    rep = owner.get("/api/v1/reports/day").json()
    assert rep["came_in"]["owner"] == rep["money_in"] == "20000.00"
    why = owner.get("/api/v1/reports/why", params={"figure": "cash_bank"}).json()
    assert {"key": "owner_money", "amount": "20000.00"} in why["steps"]
    undo = owner.post(f"{L}/groups/{r.json()['id']}/reverse", json={"reason": "typed twice"})
    assert undo.status_code == 201
    # taken back the same day: it is in neither came in nor went out
    d = owner.get(C).json()
    assert d["totals"]["cash_in"] == d["totals"]["cash_out"] == "0.00"
    rep = owner.get("/api/v1/reports/day").json()
    assert rep["money_in"] == rep["money_out"] == "0.00"
    assert owner.get(f"{C}/day/{_day(0)}").json()["entries"] == []


def test_an_old_due_leaves_the_cash_and_stays_on_the_khata(owner, other_owner):
    cash, ali = _cash(owner), _party(owner)["id"]
    owner.put(f"{C}/opening", json={"rows": [{"account_id": cash["id"], "amount": 86000}]})
    a = _pay(owner, ali, "out", 33000, -1)
    b = _pay(owner, ali, "out", 122000, -1, purpose="lending", due_date=_day(20), notes="Eid")
    real = _pay(owner, ali, "out", 500)
    khata = owner.get(f"/api/v1/parties/{ali}").json()["balance"]
    assert D(khata) == 155500 and _cash(owner)["balance"] == "-69500.00"

    rows = owner.get(f"{C}/old-dues").json()
    assert rows["total"] == "155500.00" and {r["no"] for r in rows["rows"]} == {
        a["no"],
        b["no"],
        real["no"],
    }
    ids = {"payment_ids": [a["id"], b["id"]]}
    pre = owner.post(f"{C}/old-dues/preview", json=ids).json()
    assert pre["accounts"][0]["after"] == "85500.00"
    assert _cash(owner)["balance"] == "-69500.00"  # the preview wrote nothing
    done = owner.post(f"{C}/old-dues", json=ids)
    assert done.json() == pre
    assert _cash(owner)["balance"] == "85500.00"
    assert owner.get(f"/api/v1/parties/{ali}").json()["balance"] == khata
    # as if it had never left: yesterday has no money out, today only what was really paid
    days = {x["date"]: x for x in owner.get(C).json()["days"]}
    assert days[_day(-1)]["cash_out"] == "0.00" and days[_day(0)]["cash_out"] == "500.00"
    old = owner.get(f"{L}/parties/{ali}/opening-balances").json()
    assert sorted(x["amount"] for x in old) == ["122000.00", "33000.00"]
    assert any("Eid" in x["memo"] and b["no"] in x["memo"] for x in old)
    assert _trial(owner)["balanced"] is True

    # once only, and never another shop's
    assert owner.post(f"{C}/old-dues", json=ids).status_code == 409
    theirs = {"payment_ids": [real["id"]]}
    assert other_owner.post(f"{C}/old-dues", json=theirs).status_code == 409
    # all or none
    mixed = {"payment_ids": [real["id"], a["id"]]}
    assert owner.post(f"{C}/old-dues", json=mixed).status_code == 409
    assert _cash(owner)["balance"] == "85500.00"


def test_the_days_as_a_file(owner):
    cash = _cash(owner)
    _bank(owner, opening_balance=6000)
    owner.post(f"{C}/close", json={"rows": [{"account_id": cash["id"], "counted": 0}]})
    out = owner.get("/api/v1/exports/cash-days?format=csv").text
    assert "All accounts" in out and "UBL" in out and "6000.00" in out
    page = owner.get("/api/v1/exports/cash-days?format=pdf&lang=ur")
    assert page.status_code == 200 and "تمام کھاتے" in page.text
