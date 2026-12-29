"""The shopkeeper's printed khata (2026-12-30): Waqas — phone 1 sold for 550,000 (300,000 paid
by bank), phone 2 for 650,000, phone 1 back with a 50,000 cut and 250,000 handed back, then
250,000 paid online. The A4 statement must read like the app: each line in plain words, the
money handed back in the channels, the returned phone counted as returned and out of "sold for"."""

from decimal import Decimal

from tests.test_returns_audit import A, B, _buy, _customer, _khata, _sale_return, _sell, _supplier


def _scene(owner, cat):
    sup, waqas = _supplier(owner), _customer(owner, "Waqas Discovery", "03214440001")
    d1 = _buy(owner, cat, sup, [A], cost=526000)["lines"][0]["device_id"]
    d2 = _buy(owner, cat, sup, [B], cost=600000)["lines"][0]["device_id"]
    bill1 = _sell(owner, waqas, [d1], price=550000, paid=300000)
    _sell(owner, waqas, [d2], price=650000, paid=0)
    r = _sale_return(owner, bill1, settlement="income", refund_amount=250000, kept_amount=50000)
    assert r.status_code == 201, r.text
    p = owner.post(
        "/api/v1/payments",
        json={
            "party_id": waqas["id"],
            "direction": "in",
            "amount": 250000,
            "payment": {"method": "online", "bank": "Meezan Bank"},
        },
    )
    assert p.status_code == 201, p.text
    assert _khata(owner, waqas) == 400000
    return waqas


def test_the_printed_khata_reads_like_the_app(owner, cat):
    waqas = _scene(owner, cat)
    k = owner.get(f"/api/v1/parties/{waqas['id']}/khata").json()
    ch = {c["method"]: c for c in k["channels"]}
    # the counter money and the payment are both the bank / cash accounts they went to
    assert Decimal(ch["cash"]["in"]) == 300000 and Decimal(ch["bank"]["in"]) == 250000
    assert "online" not in ch
    # the 250,000 handed back on the return went out of the cash
    assert Decimal(ch["cash"]["out"]) == 250000
    m = k["models"][0]
    assert (m["sold_to"], m["returned"]) == (1, 1)

    html = owner.get(f"/api/v1/parties/{waqas['id']}/khata-report?lang=en").text
    for words in (
        "Waqas Discovery paid on bill",
        "Came back:",
        "Cut on the return",
        "Handed back to Waqas Discovery",
        "Waqas Discovery paid (PAY-",
    ):
        assert words in html, words
    # the phone that came back is not in "sold for": 650,000 is, 1,200,000 is not
    assert "1,200,000" not in html and "650,000" in html
    ur = owner.get(f"/api/v1/parties/{waqas['id']}/khata-report?lang=ur").text
    assert "واپس آیا" in ur and "واپسی کی کٹوتی" in ur
