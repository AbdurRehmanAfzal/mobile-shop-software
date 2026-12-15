"""ADR-177: the two places an entry could be made but not put right — a closed day (recount it,
open it again) and a loan still out (its return date and note)."""

import datetime as dt

from app.core.clock import today as shop_today
from tests.conftest import login
from tests.test_purchases import _party

E = "/api/v1/expenses"
A = "490154203237518"


def _salesman(client, owner):
    owner.post(
        "/api/v1/staff",
        json={"name": "Sales", "phone": "03451112299", "password": "secret123", "role": "salesman"},
    )
    return login(client, "03451112299")


def test_a_closed_day_is_recounted_and_opened_again(owner, other_owner, client, db):
    from app.modules.expenses.service import seed_categories

    seed_categories(db)
    db.commit()
    tea = next(c["id"] for c in owner.get(f"{E}/categories").json() if c["key"] == "tea")
    assert owner.post(E, json={"category_id": tea, "amount": 300}).status_code == 201
    pre = owner.get(f"{E}/day-close/preview").json()
    assert pre["expected"] == "-300.00" and pre["closed"] is False

    r = owner.post(f"{E}/day-close", json={"counted": 0})
    assert r.status_code == 201, r.text
    close = r.json()
    assert close["difference"] == "300.00"
    assert (
        owner.post(f"{E}/day-close", json={"counted": 0}).json()["error"]["code"]
        == "day_already_closed"
    )
    assert [c["id"] for c in owner.get(f"{E}/day-close").json()] == [close["id"]]

    # an expense of that day entered afterwards, and the count was wrong too
    assert owner.post(E, json={"category_id": tea, "amount": 200}).status_code == 201
    tb = owner.get("/api/v1/reports/trial-balance").json()
    url = f"{E}/day-close/{close['id']}"
    assert _salesman(client, owner).patch(url, json={"counted": 5}).status_code == 403
    assert other_owner.patch(url, json={"counted": 5}).status_code == 404
    r = owner.patch(url, json={"counted": 100, "notes": "counted again"})
    assert r.status_code == 200, r.text
    again = r.json()
    assert again["expected"] == "-500.00" and again["cash_out"] == "500.00"
    assert again["counted"] == "100.00" and again["difference"] == "600.00"
    assert again["notes"] == "counted again" and again["id"] == close["id"]

    # opened again: with a reason, by the owner / manager, and the day can be closed once more
    assert owner.post(f"{url}/reopen", json={"reason": "x"}).status_code == 422
    assert other_owner.post(f"{url}/reopen", json={"reason": "closed too early"}).status_code == 404
    assert owner.post(f"{url}/reopen", json={"reason": "closed too early"}).status_code == 204
    assert owner.get(f"{E}/day-close").json() == []
    assert owner.get(f"{E}/day-close/preview").json()["closed"] is False
    assert owner.post(f"{E}/day-close", json={"counted": 0}).status_code == 201
    # a close is a note of the count: the books did not move for any of it
    after = owner.get("/api/v1/reports/trial-balance").json()
    assert after["balanced"] is True and after["rows"] == tb["rows"]


def test_a_loan_still_out_is_corrected(owner, other_owner, cat):
    shop = _party(owner, name="Bilal Mobiles", phone="03219876543", kinds=("shop",))
    dev = owner.post(
        "/api/v1/devices/opening-stock",
        json={
            "imei1": A,
            "brand_id": cat["brand"]["id"],
            "model_id": cat["model"]["id"],
            "condition": "box_pack",
            "pta_status": "pta_approved",
            "warranty_months": 0,
            "cost_price": 800,
        },
    ).json()
    back = shop_today() + dt.timedelta(days=3)
    r = owner.post(
        "/api/v1/loans",
        json={"device_id": dev["id"], "party_id": shop["id"], "expected_back_at": back.isoformat()},
    )
    assert r.status_code == 201, r.text
    loan = r.json()

    later = (back + dt.timedelta(days=7)).isoformat()
    url = f"/api/v1/loans/{loan['id']}"
    assert other_owner.patch(url, json={"notes": "x"}).status_code == 404
    r = owner.patch(url, json={"expected_back_at": later, "notes": "he asked for a week more"})
    assert r.status_code == 200, r.text
    assert r.json()["expected_back_at"] == later and r.json()["notes"] == "he asked for a week more"
    # only what was sent changes; the date can be taken off
    r = owner.patch(url, json={"notes": "  "})
    assert r.json()["notes"] is None and r.json()["expected_back_at"] == later
    assert owner.patch(url, json={"expected_back_at": None}).json()["expected_back_at"] is None
    assert owner.get(f"/api/v1/devices/{dev['id']}").json()["status"] == "on_loan"

    # once it is back, it is no longer changed
    assert owner.post(f"{url}/return", json={}).status_code == 200
    assert owner.patch(url, json={"notes": "late"}).json()["error"]["code"] == "loan_not_open"
