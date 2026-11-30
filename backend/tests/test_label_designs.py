"""Shopkeepers 2026-11-29 (ADR-151): the price sticker in several designs. A design only lays the
sticker's parts out: the same ticks decide what is printed, the bars are the same real code, a
price in code is only for a login that may see cost; "classic" is the sticker as it always was."""

import pytest

from app.modules.labels.designs import DESIGNS
from tests.conftest import login
from tests.test_devices import _stock

IMEI_A = "490154203237518"
NEW = [d for d in DESIGNS if d != "classic"]
ALL = "shop,name,specs,ram,battery,cycles,price,barcode,imei,serial,condition,pta,date,code,pcode"


def _phone(owner, cat):
    return _stock(
        owner, cat, imei=IMEI_A, condition="box_pack", cost_price=40000, asking_price=45000
    )


def test_classic_is_the_default_and_its_page_is_unchanged(owner, cat):
    a = _phone(owner, cat)
    url = f"/api/v1/labels/devices?ids={a['id']}&size=60x40&lang=en&fv=2&preview=true"
    plain = owner.get(url).text
    assert plain == owner.get(url + "&design=classic").text
    assert ".dz" not in plain and 'class="label"' in plain  # no design style on the classic page
    assert owner.get(url + "&design=nosuch").status_code == 422
    assert owner.get("/api/v1/labels/options").json()["designs"] == list(DESIGNS)


@pytest.mark.parametrize("design", NEW)
def test_designs_print_the_same_sticker(owner, cat, design):
    a = _phone(owner, cat)
    base = f"/api/v1/labels/devices?ids={a['id']}&lang=en&fv=2&preview=true&design={design}"
    r = owner.get(f"{base}&size=60x40&fields={ALL}&copies=2")
    assert r.status_code == 200, r.text
    page = r.text
    assert page.count(f'class="label dz d-{design}"') == 2
    assert "@page{size:60mm 40mm" in page
    for must in ("Nokia", "Rs. 45,000", IMEI_A, "Box pack", "PTA approved", "<svg"):
        assert must in page, (design, must)
    assert "undefined" not in page and "None" not in page
    # the cost in the shop's code (default word BLACKHORSE): 40,000 → KBBBB
    assert "KBBBB" in page
    # a tick taken off takes that part off, whatever the design
    bare = owner.get(f"{base}&size=60x40&fields=name,barcode").text
    for gone in ("Rs. 45,000", "Box pack", "KBBBB", "PTA approved"):
        assert gone not in bare.split("</style>")[1], (design, gone)
    assert "<svg" in bare
    no_bars = owner.get(f"{base}&size=60x40&fields=name,price").text
    assert "<svg" not in no_bars and "Rs. 45,000" in no_bars
    # a short roll keeps the compact sticker: nothing else fits it
    short = owner.get(f"{base}&w=46&h=18").text
    assert 'class="label compact"' in short and f'd-{design}"' not in short
    # an A4 sheet of stickers works too
    assert owner.get(f"{base}&size=a4").status_code == 200


def test_a_salesman_gets_no_price_code_in_any_design(client, owner, cat):
    a = _phone(owner, cat)
    owner.post(
        "/api/v1/staff",
        json={
            "name": "Counter Boy",
            "phone": "03451118801",
            "password": "secret123",
            "role": "salesman",
        },
    )
    sm = login(client, "03451118801")
    for design in NEW:
        page = sm.get(
            f"/api/v1/labels/devices?ids={a['id']}&size=60x40&lang=en&fv=2&preview=true&design={design}&fields={ALL}"
        ).text
        assert "KBBBB" not in page and "Rs. 45,000" in page, design


def test_item_stickers_in_a_design(owner, cat):
    r = owner.post(
        "/api/v1/accessories",
        json={"name": "Glass protector", "price": 500, "qty": 10, "cost": 200},
    )
    assert r.status_code == 201, r.text
    item = r.json()
    for design in NEW:
        r = owner.get(f"/api/v1/labels/items?ids={item['id']}&size=38x25&lang=en&design={design}")
        assert r.status_code == 200, (design, r.text)
        assert "Glass protector" in r.text and "Rs. 500" in r.text and f"d-{design}" in r.text
        assert "None" not in r.text


def test_a_qr_picture_scales_whole_into_any_box():
    """2026-11-30: the QR was drawn at a fixed size with no viewBox, so in a smaller box (the
    bill's 0.9 in square, a sticker) its right and lower parts were cut off"""
    import segno

    from app.modules.barcodes.codes import svg

    for value in ("INV-000001", "https://mobileshop.example/b/AbCdEfGhIjKlMnOpQrStUv"):
        pic = svg("qr", value)
        side = segno.make(value, error="m", micro=False).symbol_size(scale=4, border=2)[0]
        head = pic[: pic.index(">")]
        assert f'viewBox="0 0 {side} {side}"' in head, head
        assert 'width="100%"' in head and 'height="100%"' in head


def test_a_crowded_classic_sticker_tightens_and_a_plain_one_is_as_before(owner, cat):
    """2026-11-30: with every tick on, the classic sticker printed its price over the details and
    lost the second code off its edge"""
    a = _phone(owner, cat)
    base = f"/api/v1/labels/devices?ids={a['id']}&size=60x40&lang=en&fv=2&preview=true"
    # few lines: the sticker as it always was, no marker
    plain = owner.get(f"{base}&fields=name,price,barcode").text.split("</style>")[1]
    assert 'class="label">' in plain and "data-tight" not in plain and 'class="cc"' not in plain
    # every line: the sticker is marked to tighten (one line for the name; smaller text when even
    # that is not enough, which needs a phone with RAM and battery lines — the browser test's)
    full = owner.get(f"{base}&fields={ALL},last4").text.split("</style>")[1]
    assert 'class="label" data-tight="' in full
    # the price with both codes: the codes stand one above the other, both whole
    assert 'class="cc"><div class="code">KHBBB</div><div class="code">KBBBB</div></div>' in full
    # one code beside the price stays on the price's line
    one = owner.get(f"{base}&fields=name,price,code,barcode").text.split("</style>")[1]
    assert 'class="cc"' not in one and '<div class="code">KBBBB</div>' in one
