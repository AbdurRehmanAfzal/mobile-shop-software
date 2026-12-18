"""Shopkeepers 2026-12-18 (ADR-190): the receipt of a payment or a len-den entry can be printed at
any time, on 80 mm and A4, in the look the shop chose for its bills. "classic" stays the page it
always was; a design lays out the payment's own facts and adds none."""

import pytest

from app.modules.auth.profile import DESIGNS
from tests.test_purchases import _party

P = "/api/v1/payments"
A4 = [d for d in DESIGNS["design_a4"] if d != "classic"]
SLIP = [d for d in DESIGNS["design_80"] if d != "classic"]


def _pay(owner, **body):
    r = owner.post(P, json=body)
    assert r.status_code == 201, r.text
    return r.json()


def _page(owner, pid, **params):
    r = owner.get(f"{P}/{pid}/receipt", params={"lang": "en", **params})
    assert r.status_code == 200, r.text
    return r.text


def test_classic_stays_and_the_shops_design_is_followed(owner):
    ali = _party(owner, name="Ali Raza", phone="03211111111", kinds=("customer",))
    p = _pay(owner, party_id=ali["id"], direction="in", amount=5000)
    before_a4, before_slip = (
        _page(owner, p["id"], format="a4"),
        _page(owner, p["id"], format="thermal"),
    )
    assert "Payment received" in before_a4 and "5,000" in before_a4

    r = owner.patch(
        "/api/v1/shops/current", json={"print_prefs": {"design_a4": "navy", "design_80": "sharp"}}
    )
    assert r.status_code == 200, r.text
    a4, slip = _page(owner, p["id"], format="a4"), _page(owner, p["id"], format="thermal")
    assert 'class="band' in a4 and "Payment received" in a4 and "Ali Raza" in a4 and "5,000" in a4
    assert 'class="meta"' in slip and "Payment received" in slip and "5,000" in slip
    assert "Sale invoice" not in a4 and "Customer's signature" not in a4
    # asked for by name, the page as it always was is still there
    assert _page(owner, p["id"], format="a4", design="classic") == before_a4
    assert _page(owner, p["id"], format="thermal", design="classic") == before_slip


@pytest.mark.parametrize("fmt,design", [("a4", d) for d in A4] + [("thermal", d) for d in SLIP])
def test_every_design_prints_a_len_den_entry(owner, fmt, design):
    ali = _party(owner, name="Ali Raza", phone="03211111111", kinds=("customer",))
    p = _pay(
        owner,
        party_id=ali["id"],
        direction="out",
        amount=12500,
        purpose="lending",
        notes="till Friday",
    )
    page = _page(owner, p["id"], format=fmt, design=design)
    assert "Len-den" in page and "money given" in page
    assert "Ali Raza" in page and "12,500" in page and "till Friday" in page
    assert p["no"] in page
    assert "undefined" not in page and "None" not in page
    # nothing of a sale: no checklist of a phone, no buyer's declaration, no bill terms
    assert "Checked at the counter" not in page and "The buyer has checked" not in page
    assert "Sale invoice" not in page
    if fmt == "thermal":
        assert "80mm" in page


def test_a_deleted_payment_says_so_in_a_design(owner):
    ali = _party(owner, name="Ali Raza", phone="03211111111", kinds=("customer",))
    p = _pay(owner, party_id=ali["id"], direction="in", amount=700)
    assert owner.post(f"{P}/{p['id']}/void", json={"reason": "typed twice"}).status_code == 200
    assert "VOID" in _page(owner, p["id"], format="a4", design="minimal")
    assert "منسوخ" in _page(owner, p["id"], format="thermal", design="compact", lang="ur")
