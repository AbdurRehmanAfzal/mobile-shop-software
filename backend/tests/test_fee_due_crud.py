"""Owner (2026-12-29, ADR-208): a fee given on credit or a late fee put in by mistake is
corrected (amount, promised day, note) or waived with a reason — kept as "void", out of every sum,
the shop's fees page and its invoice; the months it gave are taken back only when asked and only
while the package still ends where that credit left it; nothing paid against it is waived."""

from tests.conftest import login, signup

SUPER = "03990000099"


def _admin(client, monkeypatch):
    monkeypatch.setattr("app.core.config.settings.superuser_phones", SUPER, raising=False)
    signup(client, shop_name="OOP Admin", owner_name="Product Owner", phone=SUPER)
    return login(client, SUPER)


def _end(admin, sid):
    return next(s for s in admin.get("/api/v1/admin/shops").json() if s["id"] == str(sid))[
        "plan_expires_at"
    ]


def test_fee_due_edit_and_waive(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    sid = owner.shop_id
    admin.patch(f"/api/v1/admin/shops/{sid}/plan", json={"plan": "basic", "monthly_fee": 1500})
    assert _end(admin, sid) is None  # no end yet: the credit starts today
    admin.post(f"/api/v1/admin/shops/{sid}/credit", json={"months": 2, "amount": 3000})
    due = admin.get(f"/api/v1/admin/shops/{sid}/fee-dues").json()["rows"][0]
    url = f"/api/v1/admin/shops/{sid}/fee-dues/{due['id']}"

    # only the provider
    assert owner.patch(url, json={"amount": 2500}).status_code == 403
    assert owner.post(f"{url}/void", json={"reason": "mistake"}).status_code == 403

    # a wrong amount is corrected while nothing was paid against it
    r = admin.patch(url, json={"amount": 2500, "note": "agreed 2,500"})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["left"] == "2500.00" and d["rows"][0]["note"] == "agreed 2,500"
    assert owner.get("/api/v1/fees").json()["dues"]["left"] == "2500.00"

    # waived with the months taken back: the end goes back, the row stays as void
    r = admin.post(f"{url}/void", json={"reason": "given by mistake", "take_back_months": True})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["left"] == "0.00" and d["total"] == "0.00"
    assert d["rows"][0]["status"] == "void" and d["rows"][0]["void_reason"] == "given by mistake"
    assert _end(admin, sid)[:10] == due["period_from"]  # where the credit started
    mine = owner.get("/api/v1/fees").json()["dues"]
    assert mine["rows"] == [] and mine["left"] == "0.00"
    assert owner.get("/api/v1/plan/reminder").json().get("fee_unpaid") in (None, "0.00", "0")
    assert "Fee still to pay" not in owner.get("/api/v1/plan/fee-invoice").text
    # twice is refused, and so is a correction of a waived fee
    assert admin.post(f"{url}/void", json={"reason": "again"}).status_code == 409
    assert admin.patch(url, json={"amount": 100}).status_code == 409


def test_waive_refused_when_paid_or_moved(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    sid = owner.shop_id
    admin.patch(f"/api/v1/admin/shops/{sid}/plan", json={"plan": "basic", "monthly_fee": 1500})
    admin.post(f"/api/v1/admin/shops/{sid}/credit", json={"months": 1, "amount": 1500})
    due = admin.get(f"/api/v1/admin/shops/{sid}/fee-dues").json()["rows"][0]
    url = f"/api/v1/admin/shops/{sid}/fee-dues/{due['id']}"

    # the package was extended after it: the months cannot be taken back, the fee can be waived
    admin.post(f"/api/v1/admin/shops/{sid}/credit", json={"months": 1, "amount": 1500})
    r = admin.post(f"{url}/void", json={"reason": "x wrong", "take_back_months": True})
    assert r.status_code == 409 and r.json()["error"]["code"] == "fee_due_moved"

    # something paid against the second one: below what was paid and waiving are refused
    second = admin.get(f"/api/v1/admin/shops/{sid}/fee-dues").json()["rows"][1]
    admin.post(f"/api/v1/admin/shops/{sid}/fee-dues/{due['id']}/void", json={"reason": "wrong one"})
    pay = admin.post(
        f"/api/v1/admin/shops/{sid}/payments", json={"amount": 1000, "method": "cash", "months": 0}
    )
    assert pay.status_code in (200, 201), pay.text
    url2 = f"/api/v1/admin/shops/{sid}/fee-dues/{second['id']}"
    r = admin.patch(url2, json={"amount": 900})
    assert r.status_code == 409 and r.json()["error"]["code"] == "fee_due_below_paid"
    r = admin.post(f"{url2}/void", json={"reason": "no"})
    assert r.status_code == 409 and r.json()["error"]["code"] == "fee_due_paid"
    assert admin.get(f"/api/v1/admin/shops/{sid}/fee-dues").json()["left"] == "500.00"
