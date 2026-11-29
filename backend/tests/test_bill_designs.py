"""Shopkeepers 2026-11-29 (ADR-150): the sale bill in several designs. A design is only a look —
every design prints the same bill; "classic" is the bill as it always was and stays the default;
an 80 mm design is all black like every slip; nothing is printed that the bill does not know."""

import pytest

from app.modules.auth.profile import DESIGNS, THERMAL_INK
from tests.test_returns_audit import A, _buy, _customer, _sell, _supplier

A4 = [d for d in DESIGNS["design_a4"] if d != "classic"]
SLIP = [d for d in DESIGNS["design_80"] if d != "classic"]


def _bill(owner, cat, paid=20000):
    owner.patch(
        "/api/v1/shops/current",
        json={
            "name_ur": "چوہدری موبائلز",
            "ntn": "1234567-8",
            "terms": "No return after 7 days.",
            "terms_ur": "سات دن بعد واپسی نہیں۔",
            "bank_details": {"wallet": "Easypaisa 0300 1234567"},
            "print_prefs": {"bank": True},
        },
    )
    p = _buy(owner, cat, _supplier(owner), [A], cost=30000)
    return _sell(owner, _customer(owner), [p["lines"][0]["device_id"]], price=35000, paid=paid)


def test_classic_is_the_default_and_unchanged_by_the_new_option(owner, cat):
    s = _bill(owner, cat)
    for fmt in ("a4", "thermal"):
        url = f"/api/v1/sales/{s['id']}/receipt?format={fmt}&lang=en"
        plain = owner.get(url).text
        assert plain == owner.get(url + "&design=classic").text
        # a design that does not exist for this paper is not an error: the shop's own prints
        assert plain == owner.get(url + "&design=nosuch").text
        assert 'class="ph"' in plain  # the shared header of the classic bill
    assert owner.get("/api/v1/shops/current").json()["print_prefs"].get("design_a4") is None


@pytest.mark.parametrize("design", A4)
def test_a4_designs_print_the_same_bill(owner, cat, design):
    s = _bill(owner, cat)
    r = owner.get(f"/api/v1/sales/{s['id']}/receipt?format=a4&lang=en&design={design}")
    assert r.status_code == 200, r.text
    page = r.text
    for must in (s["no"], A, "35,000", "20,000", "15,000", "Ahmed Khan", "1234567-8"):
        assert must in page, (design, must)
    assert "No return after 7 days." in page and "Easypaisa 0300 1234567" in page
    assert "<svg" in page  # the bill's QR is a real one
    assert THERMAL_INK not in page and "break-inside:avoid" in page
    assert "undefined" not in page and "None" not in page and "{" not in page.split("</style>")[1]
    # Urdu: right to left, in Urdu
    ur = owner.get(f"/api/v1/sales/{s['id']}/receipt?format=a4&lang=ur&design={design}").text
    if design == "bilingual":
        assert 'dir="ltr"' in ur and "Total / کل رقم" in ur and "چوہدری موبائلز" in ur
        assert "No return after 7 days." in ur and "سات دن بعد واپسی نہیں۔" in ur
    else:
        assert 'dir="rtl"' in ur and "کل رقم" in ur and "Total" not in ur.split("</style>")[1]


@pytest.mark.parametrize("design", SLIP)
def test_80mm_designs_print_the_same_bill_in_full_black(owner, cat, design):
    s = _bill(owner, cat)
    r = owner.get(f"/api/v1/sales/{s['id']}/receipt?format=thermal&lang=en&design={design}")
    assert r.status_code == 200, r.text
    page = r.text
    for must in (s["no"], A, "35,000", "20,000", "15,000", "Ahmed Khan"):
        assert must in page, (design, must)
    assert "80mm auto" in page
    # ADR-135: the ink rule is the last thing in the style, and no design fills a band
    style = page.split("<style>")[1].split("</style>")[0]
    assert style.rstrip().endswith(THERMAL_INK)
    assert "background: #0" not in style and "background: #1" not in style
    assert "undefined" not in page and "None" not in page


def test_the_shop_chooses_and_the_ticks_keep_the_choice(owner, cat):
    s = _bill(owner, cat)
    r = owner.patch(
        "/api/v1/shops/current",
        json={"print_prefs": {"design_a4": "navy", "design_80": "barcode", "bank": True}},
    )
    assert r.status_code == 200, r.text
    assert r.json()["print_prefs"]["design_a4"] == "navy"
    a4 = owner.get(f"/api/v1/sales/{s['id']}/receipt?format=a4&lang=en").text
    assert 'class="band' in a4
    slip = owner.get(f"/api/v1/sales/{s['id']}/receipt?format=thermal&lang=en").text
    assert 'class="billbars' in slip and slip.count("<svg") >= 3  # bill no, IMEI, QR
    # a screen that saves only the ticks (an older app) does not lose the designs
    r = owner.patch("/api/v1/shops/current", json={"print_prefs": {"qr": False, "bank": True}})
    pp = r.json()["print_prefs"]
    assert pp["design_a4"] == "navy" and pp["design_80"] == "barcode" and pp["qr"] is False
    assert 'class="band' in owner.get(f"/api/v1/sales/{s['id']}/receipt?format=a4").text
    # back to the bill as it was
    owner.patch("/api/v1/shops/current", json={"print_prefs": {"design_a4": "classic"}})
    assert 'class="ph"' in owner.get(f"/api/v1/sales/{s['id']}/receipt?format=a4").text
    # a design of the other paper, or an unknown one, is refused
    for bad in ({"design_a4": "barcode"}, {"design_80": "navy"}, {"design_a4": "x"}):
        assert owner.patch("/api/v1/shops/current", json={"print_prefs": bad}).status_code == 422


def test_a_design_claims_nothing_the_bill_does_not_know(owner, cat):
    s = _bill(owner, cat, paid=35000)
    tax = owner.get(f"/api/v1/sales/{s['id']}/receipt?format=a4&lang=en&design=tax").text
    assert "FBR" not in tax.split("</style>")[1]  # no FBR line without an FBR number
    assert "HS Code" not in tax and "Sales tax paid at import" not in tax
    chk = owner.get(f"/api/v1/sales/{s['id']}/receipt?format=a4&lang=en&design=inspection").text
    assert "tick each one" in chk and "PASS" not in chk and "✓" not in chk
    navy = owner.get(f"/api/v1/sales/{s['id']}/receipt?format=a4&lang=en&design=navy").text
    assert 'class="chip">Paid' in navy
