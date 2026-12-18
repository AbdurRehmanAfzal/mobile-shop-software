"""Shopkeepers 2026-12-18 (ADR-191): a wrong entry in Cash & bank can be corrected where it is
seen. A move between accounts and the owner's own money are corrected as undo + re-entry in one
transaction; the old entry stays, taken back; the books stay balanced and the days add up."""

from decimal import Decimal as D

from tests.test_cash_days import C, L, _bank, _cash, _day, _sums, _trial


def _bal(c, account_id) -> D:
    return D(next(a for a in c.get(f"{L}/accounts").json() if a["id"] == account_id)["balance"])


def test_a_wrong_move_is_corrected(owner):
    cash, ubl, mcb = _cash(owner), _bank(owner), _bank(owner, name="MCB")
    owner.post(f"{C}/owner-money", json={"account_id": cash["id"], "amount": 50000})
    r = owner.post(
        f"{L}/transfers",
        json={"from_account_id": cash["id"], "to_account_id": ubl["id"], "amount": 5000},
    )
    assert r.status_code == 201, r.text
    old = r.json()
    one = owner.get(f"{L}/transfers/{old['id']}")
    assert one.status_code == 200 and one.json()["to_account_id"] == ubl["id"]

    # it was 3,000 and it went to MCB
    body = {"from_account_id": cash["id"], "to_account_id": mcb["id"], "amount": 3000}
    assert owner.put(f"{L}/transfers/{old['id']}", json=body).status_code == 422  # no reason
    r = owner.put(f"{L}/transfers/{old['id']}", json={**body, "reason": "wrong bank"})
    assert r.status_code == 200, r.text
    new = r.json()
    assert new["id"] != old["id"] and D(new["amount"]) == 3000 and new["to_name"] == "MCB"
    assert _bal(owner, cash["id"]) == 47000
    assert _bal(owner, ubl["id"]) == 0 and _bal(owner, mcb["id"]) == 3000
    rows = {t["id"]: t for t in owner.get(f"{L}/transfers").json()}
    assert rows[old["id"]]["reversed"] is True and rows[new["id"]]["reversed"] is False
    # the old one cannot be corrected twice; the same account twice is refused and changes nothing
    assert (
        owner.put(f"{L}/transfers/{old['id']}", json={**body, "reason": "again"}).status_code == 409
    )
    bad = {
        "from_account_id": cash["id"],
        "to_account_id": cash["id"],
        "amount": 10,
        "reason": "oops",
    }
    assert owner.put(f"{L}/transfers/{new['id']}", json=bad).status_code == 422
    assert owner.get(f"{L}/transfers/{new['id']}").json()["reversed"] is False
    assert _bal(owner, mcb["id"]) == 3000
    # the day still adds up and the books balance
    day = owner.get(f"{C}/day/{_day(0)}").json()["day"]
    assert _sums(day)
    assert _trial(owner)["balanced"] is True


def test_the_owners_own_money_is_corrected(owner, other_owner):
    cash, ubl = _cash(owner), _bank(owner)
    r = owner.post(f"{C}/owner-money", json={"account_id": cash["id"], "amount": 20000})
    assert r.status_code == 201, r.text
    gid = r.json()["id"]
    one = owner.get(f"{C}/owner-money/{gid}").json()
    assert D(one["amount"]) == 20000 and one["account_id"] == cash["id"] and one["note"] is None

    # it was 2,000, into the bank
    r = owner.put(
        f"{C}/owner-money/{gid}",
        json={
            "account_id": ubl["id"],
            "amount": 2000,
            "note": "from home",
            "reason": "one zero too many",
        },
    )
    assert r.status_code == 200, r.text
    new = r.json()
    assert new["id"] != gid and D(new["amount"]) == 2000 and new["note"] == "from home"
    assert new["date"] == _day(0)
    assert _bal(owner, cash["id"]) == 0 and _bal(owner, ubl["id"]) == 2000
    assert owner.get(f"{C}/owner-money/{gid}").json()["reversed"] is True
    body = {"account_id": ubl["id"], "amount": 1, "reason": "again"}
    assert owner.put(f"{C}/owner-money/{gid}", json=body).status_code == 409
    # another shop's entry is not found
    assert other_owner.get(f"{C}/owner-money/{new['id']}").status_code == 404
    assert other_owner.put(f"{C}/owner-money/{new['id']}", json=body).status_code == 404
    # came in today: only the right 2,000
    whole = owner.get(f"{C}/day/{_day(0)}").json()["day"]
    assert _sums(whole) and D(whole["cash_in"]) == 2000
    assert _trial(owner)["balanced"] is True
