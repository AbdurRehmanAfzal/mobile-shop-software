"""Owner 2026-12-02: a receipt for every fee payment (also one the provider recorded himself), as
an A4 page or an 80 mm slip; and the provider corrects a shop owner's login number."""

from app.modules.auth.profile import THERMAL_INK
from tests.conftest import login, signup
from tests.test_plan_reminders import _admin

A = "/api/v1/admin"


def _recorded(admin, shop_id):
    r = admin.post(
        f"{A}/shops/{shop_id}/payments",
        json={"amount": 3000, "method": "easypaisa", "months": 1, "reference": "TX-55"},
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_a_payment_the_provider_recorded_has_a_receipt_in_both_sizes(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    p = _recorded(admin, owner.shop_id)
    assert p["receipt_no"]
    a4 = admin.get(f"{A}/fee-payments/{p['id']}/receipt")
    assert a4.status_code == 200 and p["receipt_no"] in a4.text
    assert "Test Mobile" in a4.text and "Rs. 3,000" in a4.text and "TX-55" in a4.text
    assert "size:A4" in a4.text and THERMAL_INK not in a4.text
    slip = admin.get(f"{A}/fee-payments/{p['id']}/receipt", params={"format": "thermal"})
    assert slip.status_code == 200 and "80mm" in slip.text and p["receipt_no"] in slip.text
    # the black-ink rule comes last in the slip's style (ADR-135)
    assert slip.text.index(THERMAL_INK) > slip.text.index("small")
    ur = admin.get(f"{A}/fee-payments/{p['id']}/receipt", params={"lang": "ur"})
    assert 'dir="rtl"' in ur.text and "رسید" in ur.text
    # the shop prints the same page, in both sizes
    own = owner.get(f"/api/v1/plan/receipts/{p['id']}", params={"format": "thermal"})
    assert own.status_code == 200 and THERMAL_INK in own.text and p["receipt_no"] in own.text
    assert owner.get(f"/api/v1/plan/receipts/{p['id']}").text == a4.text
    assert (
        admin.get(f"{A}/fee-payments/{p['id']}/receipt", params={"format": "x"}).status_code == 422
    )


def test_only_the_provider_and_only_an_approved_payment(client, owner, other_owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    p = _recorded(admin, owner.shop_id)
    assert owner.get(f"{A}/fee-payments/{p['id']}/receipt").status_code == 403
    # another shop cannot print it from its own side either
    assert other_owner.get(f"/api/v1/plan/receipts/{p['id']}").status_code == 404
    # ADR-205: a proof still waiting prints as an unpaid invoice, never as a receipt
    r = owner.post("/api/v1/fees", json={"amount": 3000, "method": "sadapay", "months": 1})
    assert r.status_code == 201, r.text
    wait = admin.get(f"{A}/fee-payments/{r.json()['id']}/receipt")
    assert wait.status_code == 200 and "UNPAID" in wait.text and "Renewal receipt" not in wait.text


def test_the_provider_corrects_an_owners_login_number(client, owner, other_owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    url = f"{A}/shops/{owner.shop_id}/owner-phone"
    # a number another login uses, and a number that is not one, are refused
    r = admin.post(url, json={"phone": "03119876543"})
    assert r.status_code == 409 and r.json()["error"]["code"] == "phone_taken"
    assert admin.post(url, json={"phone": "12345678"}).status_code == 422
    assert owner.post(url, json={"phone": "03007778888"}).status_code == 403
    r = admin.post(url, json={"phone": "0300 777 8888"})
    assert r.status_code == 200, r.text
    assert r.json()["phone"] == "03007778888"
    # the old number no longer logs in; the new one does, with the same password and the same shop
    assert (
        client.post(
            "/api/v1/auth/login", json={"phone": "03001234567", "password": "secret123"}
        ).status_code
        == 401
    )
    again = login(client, "03007778888")
    assert again.shop_id == owner.shop_id
    rows = {s["id"]: s for s in admin.get(f"{A}/shops").json()}
    assert rows[owner.shop_id]["owner_phone"] == "03007778888"
    # the old number is free again
    signup(client, phone="03001234567", shop_name="New Shop")
    # one staff member's number, by its id
    st = again.post(
        "/api/v1/staff",
        json={"name": "Bilal", "phone": "03211112222", "password": "secret123", "role": "salesman"},
    ).json()
    r = admin.post(url, json={"phone": "03211113333", "user_id": st["id"]})
    assert r.status_code == 200 and r.json()["name"] == "Bilal"
    assert login(client, "03211113333").me["user"]["role"] == "salesman"
