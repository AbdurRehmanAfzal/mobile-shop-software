"""Owner 2026-12-21 (ADR-200): a shop that does not pay within the grace days owes a late fee,
once for that ending of its package. It is one `fee_dues` row, so the fees page, the invoices and
the approval treat it as fee still unpaid; the reminder says it before it is charged."""

import datetime as dt

import pytest

from app.modules.notifications import jobs
from app.modules.plan import clockguard, latefee
from tests.test_plan_reminders import _admin, _expire_in

A = "/api/v1/admin"


@pytest.fixture(autouse=True)
def _rule_on(monkeypatch):
    clockguard.reset_for_tests()
    monkeypatch.setattr(latefee, "FROM", dt.date(2020, 1, 1))


def _reminder(owner):
    return owner.get("/api/v1/plan/reminder").json()


def test_the_shop_is_told_first_then_charged_once(client, db, owner, monkeypatch):
    _admin(client, monkeypatch)
    _expire_in(db, owner, 20)
    assert _reminder(owner)["late_fee"] is None  # nothing is due: nothing to say
    # in the grace days: the fee and the day it starts are said, nothing is charged
    _expire_in(db, owner, -3)
    r = _reminder(owner)
    on = (dt.datetime.now(dt.UTC).date() + dt.timedelta(days=5)).isoformat()
    assert r["stage"] == "grace"
    assert r["late_fee"] == {"amount": "500.00", "per_day": "0.00", "on": on, "charged": False}
    assert r["fee_unpaid"] == "0.00"
    # past the grace days: charged, as fee still unpaid
    _expire_in(db, owner, -8)
    r = _reminder(owner)
    assert r["stage"] == "locked" and r["late_fee"]["charged"] is True
    assert r["fee_unpaid"] == "500.00"
    # asking again, and the scheduler, never charge it a second time
    _reminder(owner)
    assert jobs.tick(db)["late_fees"] == 0
    rows = owner.get("/api/v1/fees").json()["dues"]["rows"]
    assert len(rows) == 1 and rows[0]["kind"] == "late" and rows[0]["months"] == 0
    assert rows[0]["invoice_no"].startswith("LATE-") and rows[0]["amount"] == "500.00"
    assert "Late fee" in owner.get("/api/v1/plan/fee-invoice").text
    log = owner.get("/api/v1/audit", params={"entity": "fee_due"}).json()
    log = log["items"] if isinstance(log, dict) else log
    assert [x["action"] for x in log] == ["late_fee"]


def test_the_scheduler_charges_a_shop_that_never_logs_in(client, db, owner, monkeypatch):
    _admin(client, monkeypatch)
    _expire_in(db, owner, -8)
    assert jobs.tick(db)["late_fees"] == 1
    assert jobs.tick(db)["late_fees"] == 0
    assert _reminder(owner)["fee_unpaid"] == "500.00"


def test_the_payment_clears_it_first_and_a_new_ending_starts_clean(client, db, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    _expire_in(db, owner, -8)
    _reminder(owner)
    # the renewal invoice has it on its own line, in the total, with the fees page's address
    inv = admin.get(f"{A}/shops/{owner.shop_id}/renewal-invoice", params={"lang": "en"}).text
    assert "Late fee (not paid within the 7 grace days)" in inv and "3,000" in inv
    assert "/more/fees" in inv and "cloud servers" in inv
    msg = admin.get(
        f"{A}/shops/{owner.shop_id}/renewal-invoice/message", params={"lang": "en"}
    ).json()["text"]
    assert "Late fee: " in msg and "/more/fees" in msg and "3,000" in msg
    pid = owner.post("/api/v1/fees", json={"amount": 3000, "method": "Easypaisa", "months": 1})
    r = admin.post(f"{A}/fee-payments/{pid.json()['id']}/approve", json={})
    assert r.status_code == 200, r.text
    assert r.json()["to_dues"] == "500.00" and r.json()["months"] == 1
    r = _reminder(owner)
    assert r["stage"] == "none" and r["fee_unpaid"] == "0.00" and r["late_fee"] is None


def test_a_payment_waiting_to_be_checked_is_not_late(client, db, owner, monkeypatch):
    _admin(client, monkeypatch)
    _expire_in(db, owner, -8)
    # a payment waiting to be checked: the shop has paid, it is not late
    owner.post("/api/v1/fees", json={"amount": 2500, "method": "Easypaisa", "months": 1})
    assert _reminder(owner)["fee_unpaid"] == "0.00" and jobs.tick(db)["late_fees"] == 0


def test_not_a_trial_not_an_old_ending_and_not_when_switched_off(client, db, owner, monkeypatch):
    import uuid

    from app.modules.auth.models import Shop

    admin = _admin(client, monkeypatch)
    _expire_in(db, owner, -8)
    org = db.get(Shop, uuid.UUID(owner.shop_id)).organisation
    org.plan = "trial"
    db.commit()
    r = _reminder(owner)
    assert r["late_fee"] is None and r["fee_unpaid"] == "0.00"
    # a package that ended before the rule existed
    org.plan = "pro"
    db.commit()
    monkeypatch.setattr(latefee, "FROM", dt.date(2999, 1, 1))
    assert _reminder(owner)["late_fee"] is None and jobs.tick(db)["late_fees"] == 0
    # the provider switches it off
    monkeypatch.setattr(latefee, "FROM", dt.date(2020, 1, 1))
    b = admin.put(f"{A}/billing", json={"schedule": {"late_fee": 0}}).json()
    assert b["schedule"]["late_fee"] == 0
    assert _reminder(owner)["late_fee"] is None and jobs.tick(db)["late_fees"] == 0
    # and sets his own amount; the shop is told before the grace ends
    assert admin.put(f"{A}/billing", json={"schedule": {"late_fee": 750}}).status_code == 200
    _expire_in(db, owner, -2)
    assert _reminder(owner)["late_fee"]["amount"] == "750.00"
    inv = admin.get(f"{A}/shops/{owner.shop_id}/renewal-invoice", params={"lang": "en"}).text
    assert "After that a late fee of" in inv and "750" in inv


def test_a_fine_per_day_raises_the_same_row_and_stops(client, db, owner, monkeypatch):
    """ADR-201: the provider's fine per day is no second charge — the one row grows, day by day,
    while the package is not renewed, never while a payment waits, and 30 days at most"""
    admin = _admin(client, monkeypatch)
    b = admin.put(f"{A}/billing", json={"schedule": {"late_fee": 500, "late_fee_per_day": 50}})
    assert b.json()["schedule"]["late_fee_per_day"] == 50
    # in the grace days the shop is told both figures
    _expire_in(db, owner, -3)
    r = _reminder(owner)["late_fee"]
    assert r["amount"] == "550.00" and r["per_day"] == "50.00" and r["charged"] is False
    inv = admin.get(f"{A}/shops/{owner.shop_id}/renewal-invoice", params={"lang": "en"}).text
    assert "more for every day it stays unpaid" in inv
    # the first late day: the fixed amount and one day's fine
    _expire_in(db, owner, -8)
    assert jobs.tick(db)["late_fees"] == 1
    assert _reminder(owner)["fee_unpaid"] == "550.00"
    # three days on: the same row, raised; asking twice in a day changes nothing
    later = lambda n: dt.datetime.now(dt.UTC) + dt.timedelta(days=n)
    assert latefee.sweep(db, later(3)) == 0
    assert latefee.sweep(db, later(3)) == 0
    rows = owner.get("/api/v1/fees").json()["dues"]["rows"]
    assert len(rows) == 1 and rows[0]["amount"] == "700.00"
    inv = admin.get(f"{A}/shops/{owner.shop_id}/renewal-invoice", params={"lang": "en"}).text
    assert "The late fee grows by" in inv and "The software is paused" in inv
    # a payment waiting to be checked stops the fine
    pid = owner.post("/api/v1/fees", json={"amount": 3200, "method": "Easypaisa", "months": 1})
    latefee.sweep(db, later(6))
    assert owner.get("/api/v1/fees").json()["dues"]["rows"][0]["amount"] == "700.00"
    # approved: the late fee is cleared first, the package runs again
    r = admin.post(f"{A}/fee-payments/{pid.json()['id']}/approve", json={})
    assert r.status_code == 200 and r.json()["to_dues"] == "700.00"
    assert _reminder(owner)["fee_unpaid"] == "0.00"


def test_the_fine_per_day_has_an_end(client, db, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    admin.put(f"{A}/billing", json={"schedule": {"late_fee": 0, "late_fee_per_day": 100}})
    _expire_in(db, owner, -8 - 200)
    jobs.tick(db)
    rows = owner.get("/api/v1/fees").json()["dues"]["rows"]
    assert len(rows) == 1 and rows[0]["amount"] == f"{100 * latefee.MAX_DAYS}.00"
