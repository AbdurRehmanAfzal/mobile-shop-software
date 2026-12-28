"""Owner 2026-12-28 (ADR-205): any number of months; a fee payment changed while it waits (by the
shop or the provider), its words fixed, taken back and corrected — the shop's package given back
exactly as it was, the row never erased; the receipt (paid / unpaid / cancelled) and the
thank-you with what the package costs, what was saved and the days it covers."""

import datetime as dt
from decimal import Decimal

from tests.test_plan_reminders import _admin

A = "/api/v1/admin"
F = "/api/v1/fees"


def _shop(admin, sid):
    r = admin.get(f"{A}/shops/{sid}")
    assert r.status_code == 200, r.text
    return r.json()


def _end(admin, sid) -> str | None:
    v = _shop(admin, sid)["plan_expires_at"]
    return v[:10] if v else None


def _pay(admin, sid, **kw):
    body = {"amount": 1500, "method": "cash", "months": 1, **kw}
    r = admin.post(f"{A}/shops/{sid}/payments", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def test_a_shop_picks_five_months_and_the_thank_you_says_it_all(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    order = {"plan": "pro", "modules": [], "addons": [], "months": 5}
    q = owner.post(f"{F}/quote", json=order).json()
    assert Decimal(q["total"]) == 25000 and q["months"] == 5
    assert owner.get(f"{F}/catalog").json()["custom_months"] == {"min": 1, "max": 60}
    r = owner.post(F, json={"amount": 25000, "method": "easypaisa", "order": order})
    assert r.status_code == 201 and r.json()["months"] == 5
    pid = r.json()["id"]
    # waiting: the page is an unpaid invoice
    wait = owner.get(f"/api/v1/plan/receipts/{pid}")
    assert wait.status_code == 200 and "UNPAID" in wait.text
    ok = admin.post(f"{A}/fee-payments/{pid}/approve", json={})
    assert ok.status_code == 200, ok.text
    row = ok.json()
    assert row["period_from"] and row["period_to"] == _end(admin, owner.shop_id)
    start = dt.date.fromisoformat(row["period_from"])
    end = dt.date.fromisoformat(row["period_to"])
    assert 148 <= (end - start).days <= 155
    rem = owner.get("/api/v1/plan/reminder").json()["renewed"]
    assert rem["months"] == 5 and rem["plan"] == "pro"
    assert Decimal(rem["total"]) == 25000 and Decimal(rem["actual"]) == 25000
    assert rem["to"] == row["period_to"] and rem["next"] == str(end + dt.timedelta(days=1))
    paid = owner.get(f"/api/v1/plan/receipts/{pid}", params={"lang": "roman"}).text
    assert "PAID" in paid and "UNPAID" not in paid and "Agli payment" in paid
    assert "Pro package" in paid and "Rs. 25,000" in paid


def test_a_year_shows_the_discount_on_the_thank_you(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    order = {"plan": "pro", "modules": [], "addons": [], "months": 12}
    r = owner.post(F, json={"amount": 57000, "method": "bank", "order": order})
    admin.post(f"{A}/fee-payments/{r.json()['id']}/approve", json={})
    rem = owner.get("/api/v1/plan/reminder").json()["renewed"]
    # 12 x 5,000 = 60,000 less 5 % for one year
    assert Decimal(rem["actual"]) == 60000 and Decimal(rem["saved"]) == 3000
    assert rem["discount_pct"] == 5
    page = owner.get(f"/api/v1/plan/receipts/{r.json()['id']}").text
    assert "Your discount" in page and "- Rs. 3,000" in page


def test_the_shop_changes_or_withdraws_a_payment_while_it_waits(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    one = {"plan": "pro", "modules": [], "addons": [], "months": 1}
    r = owner.post(F, json={"amount": 5000, "method": "jazzcash", "order": one})
    pid = r.json()["id"]
    # he wants three months after all: the server prices the order again
    ch = owner.put(
        f"{F}/{pid}",
        json={"order": {**one, "months": 3}, "amount": 15000, "reference": "TX-9"},
    )
    assert ch.status_code == 200, ch.text
    assert ch.json()["months"] == 3 and Decimal(ch.json()["order"]["total"]) == 15000
    assert Decimal(ch.json()["amount"]) == 15000 and ch.json()["reference"] == "TX-9"
    # the provider may change it too while it waits
    ad = admin.patch(f"{A}/fee-payments/{pid}", json={"order": {**one, "months": 2}})
    assert ad.status_code == 200 and ad.json()["months"] == 2
    # another one taken back by the shop: kept, marked void
    w = owner.post(F, json={"amount": 100, "method": "cash", "months": 1}).json()
    gone = owner.delete(f"{F}/{w['id']}")
    assert gone.status_code == 200 and gone.json()["status"] == "void"
    assert any(
        p["id"] == w["id"] and p["status"] == "void" for p in owner.get(F).json()["payments"]
    )
    # once approved the shop can no longer change it
    admin.post(f"{A}/fee-payments/{pid}/approve", json={})
    assert owner.put(f"{F}/{pid}", json={"amount": 1}).status_code == 409
    assert owner.delete(f"{F}/{pid}").status_code == 409


def test_the_provider_fixes_words_and_undoes_a_payment_exactly(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    sid = owner.shop_id
    before = _shop(admin, sid)
    p = _pay(admin, sid, amount=15000, months=3, reference="X")
    assert _end(admin, sid) != (before["plan_expires_at"] or "")[:10]
    # the words of an approved payment: nothing else moves
    end = _end(admin, sid)
    fix = admin.patch(
        f"{A}/fee-payments/{p['id']}",
        json={"method": "bank", "reference": "TX-77", "paid_on": "2026-12-20", "note": "ok"},
    )
    assert fix.status_code == 200 and fix.json()["reference"] == "TX-77"
    assert fix.json()["paid_on"] == "2026-12-20" and _end(admin, sid) == end
    # its money is never edited in place
    assert admin.patch(f"{A}/fee-payments/{p['id']}", json={"amount": 1}).status_code == 409
    # undone: the shop has exactly what it had before, the row stays as void
    v = admin.post(f"{A}/fee-payments/{p['id']}/void", json={"reason": "typed twice"})
    assert v.status_code == 200, v.text
    assert v.json()["status"] == "void" and v.json()["void_reason"] == "typed twice"
    after = _shop(admin, sid)
    assert after["plan_expires_at"] == before["plan_expires_at"]
    assert after["plan"] == before["plan"] and after["monthly_fee"] == before["monthly_fee"]
    assert (
        admin.post(f"{A}/fee-payments/{p['id']}/void", json={"reason": "again"}).status_code == 409
    )
    rows = admin.get(f"{A}/shops/{sid}/fee-payments").json()
    assert [r["status"] for r in rows if r["id"] == p["id"]] == ["void"]
    assert "CANCELLED" in admin.get(f"{A}/fee-payments/{p['id']}/receipt").text
    # a void payment is no longer in the month's takings
    assert Decimal(admin.get(f"{A}/fee-stats").json()["month_total"]) == 0


def test_undo_waits_for_a_later_change_or_takes_only_the_money(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    sid = owner.shop_id
    first = _pay(admin, sid, months=1)
    _pay(admin, sid, months=1)  # a later payment moved the end date again
    end = _end(admin, sid)
    r = admin.post(f"{A}/fee-payments/{first['id']}/void", json={"reason": "wrong shop"})
    assert r.status_code == 409 and r.json()["error"]["code"] == "fee_undo_changed"
    rows = {x["id"]: x for x in admin.get(f"{A}/shops/{sid}/fee-payments").json()}
    assert rows[first["id"]]["undo_block"] == "changed"
    only = admin.post(
        f"{A}/fee-payments/{first['id']}/void", json={"reason": "wrong shop", "keep_plan": True}
    )
    assert only.status_code == 200 and only.json()["status"] == "void"
    assert _end(admin, sid) == end  # the package was left as it is


def test_a_payment_entered_wrong_is_corrected_with_its_own_receipt(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    sid = owner.shop_id
    before = _shop(admin, sid)["plan_expires_at"]
    # six months were paid; one month and the wrong amount were entered
    wrong = _pay(admin, sid, amount=5000, months=1)
    order = {"plan": "pro", "modules": [], "addons": [], "months": 6}
    c = admin.post(
        f"{A}/fee-payments/{wrong['id']}/correct",
        json={"reason": "he paid six months", "amount": 30000, "order": order},
    )
    assert c.status_code == 201, c.text
    new = c.json()
    assert new["status"] == "approved" and new["months"] == 6
    assert new["replaces_no"] == wrong["receipt_no"] and new["receipt_no"] != wrong["receipt_no"]
    assert Decimal(new["amount"]) == 30000 and new["order"]["plan"] == "pro"
    # counted from the end the shop had before the wrong entry, not on top of it
    start = dt.datetime.fromisoformat(before).date() if before else dt.date.today()
    end = dt.date.fromisoformat(_end(admin, sid))
    assert 178 <= (end - start).days <= 186
    old = next(
        x for x in admin.get(f"{A}/shops/{sid}/fee-payments").json() if x["id"] == wrong["id"]
    )
    assert old["status"] == "void" and old["void_reason"].startswith("corrected")
    assert (
        f"Corrects receipt {wrong['receipt_no']}"
        in admin.get(f"{A}/fee-payments/{new['id']}/receipt").text
    )
    # a wrong end date: corrected with the date the provider types
    fixed = admin.post(
        f"{A}/fee-payments/{new['id']}/correct",
        json={"reason": "date agreed", "amount": 30000, "months": 6, "until": "2027-07-31"},
    )
    assert fixed.status_code == 201, fixed.text
    assert _end(admin, sid) == "2027-07-31" and fixed.json()["period_to"] == "2027-07-31"


def test_only_the_provider_runs_the_fee_crud(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    p = _pay(admin, owner.shop_id)
    assert owner.get(f"{A}/shops/{owner.shop_id}").status_code == 403
    assert owner.get(f"{A}/shops/{owner.shop_id}/fee-payments").status_code == 403
    assert owner.patch(f"{A}/fee-payments/{p['id']}", json={"note": "x"}).status_code == 403
    assert owner.post(f"{A}/fee-payments/{p['id']}/void", json={"reason": "xxx"}).status_code == 403
    body = {"reason": "xxx", "amount": 1}
    assert owner.post(f"{A}/fee-payments/{p['id']}/correct", json=body).status_code == 403
