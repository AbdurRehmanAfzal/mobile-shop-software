"""ADR-161: the slip of a return — 80 mm or A4, for a buyer's return and for a return to a seller."""

from app.modules.auth.profile import THERMAL_INK
from app.modules.exports.frame import PRINT_SAFE
from tests.conftest import login
from tests.test_returns_ledger import IMEIS, _setup

R = "/api/v1/returns"


def _returns(owner):
    rows = owner.get(R).json()
    sale = {r["party_name"]: r for r in rows if r["kind"] == "sale"}
    pur = next(r for r in rows if r["kind"] == "purchase")
    return sale, pur


def test_a_buyers_return_prints_as_a_slip_and_as_a_page(owner, cat):
    _setup(owner, cat)
    sale, _pur = _returns(owner)
    city = sale["City Mobile"]  # 35,000 back: 34,000 handed over, 1,000 kept
    r = owner.get(f"{R}/{city['id']}/receipt", params={"lang": "en"})
    assert r.status_code == 200, r.text
    slip = r.text
    assert "Sale return" in slip and city["no"] in slip and "Test Mobile" in slip
    assert "City Mobile" in slip and IMEIS[2] in slip and "Samsung" in slip
    assert "35,000" in slip and "34,000" in slip and "1,000" in slip
    assert "Changed mind" in slip and "Khata after this return" in slip
    # 80 mm: the black-ink rule comes last (ADR-135); no signature lines on a slip
    assert "80mm" in slip and slip.index(THERMAL_INK) > slip.index("small")
    assert "Their signature" not in slip
    a4 = owner.get(f"{R}/{city['id']}/receipt", params={"lang": "en", "format": "a4"}).text
    assert "size:A4" in a4 and PRINT_SAFE in a4 and THERMAL_INK not in a4
    assert "Their signature" in a4 and "35,000" in a4
    # the customer's return went on his khata: nothing handed over, the shop now owes him 2,000
    ahmed = owner.get(f"{R}/{sale['Ahmed Khan']['id']}/receipt", params={"lang": "en"}).text
    assert "Went on the khata" in ahmed and "5,000" in ahmed and "Cash handed back" not in ahmed
    assert "2,000" in ahmed and "the shop owes them" in ahmed and "Fault" in ahmed
    # the shop's language by default (Urdu), and by request
    ur = owner.get(f"{R}/{city['id']}/receipt").text
    assert 'dir="rtl"' in ur and "فروخت کی واپسی" in ur
    assert owner.get(f"{R}/{city['id']}/receipt", params={"format": "x"}).status_code == 422


def test_a_return_to_a_seller_and_who_sees_its_amounts(client, owner, other_owner, cat):
    _setup(owner, cat)
    _sale, pur = _returns(owner)
    slip = owner.get(f"{R}/{pur['id']}/receipt", params={"lang": "en"}).text
    assert "Purchase return" in slip and "Rehman Traders" in slip and IMEIS[3] in slip
    assert "Returned to" in slip and "4,000" in slip and "Went on the khata" in slip
    assert "18,000" in slip and "the shop owes them" in slip
    # a login without cost gets the slip without the shop's costs
    owner.post(
        "/api/v1/staff",
        json={"name": "Bilal", "phone": "03211112222", "password": "secret123", "role": "salesman"},
    )
    sm = login(client, "03211112222")
    plain = sm.get(f"{R}/{pur['id']}/receipt", params={"lang": "en"})
    assert plain.status_code == 200 and IMEIS[3] in plain.text
    assert "4,000" not in plain.text and "18,000" not in plain.text
    # another shop cannot open it
    assert other_owner.get(f"{R}/{pur['id']}/receipt").status_code == 404
    # a deleted return says so
    assert (
        owner.post(f"{R}/{pur['id']}/void", json={"reason": "entered by mistake"}).status_code
        == 200
    )
    assert "DELETED" in owner.get(f"{R}/{pur['id']}/receipt", params={"lang": "en"}).text
