"""The owner's scenario (2026-12-29): a phone bought for 526,000 is sold to Waqas for 550,000
(300,000 paid, 250,000 on udhaar); a second one bought for 600,000 is sold to him for 650,000 on
udhaar; then the first comes back for 500,000 (a 50,000 cut), nothing handed over, the rest kept
in his khata. Books: khata 400,000, profit 100,000, the first phone back in stock at 526,000."""

from decimal import Decimal

from tests.test_returns_audit import (
    A,
    B,
    _books,
    _buy,
    _customer,
    _device,
    _khata,
    _profit,
    _sale_return,
    _sell,
    _supplier,
)


def test_waqas_two_phones_one_return(owner, cat):
    sup, waqas = _supplier(owner), _customer(owner, "Waqas Discovery", "03214440001")
    d1 = _buy(owner, cat, sup, [A], cost=526000)["lines"][0]["device_id"]
    d2 = _buy(owner, cat, sup, [B], cost=600000)["lines"][0]["device_id"]
    bill1 = _sell(owner, waqas, [d1], price=550000, paid=300000)
    bill2 = _sell(owner, waqas, [d2], price=650000, paid=0)
    assert _khata(owner, waqas) == 900000 and _profit(owner) == 74000

    # the return form's choice: cut 50,000, hand back 0, the rest stays in the khata
    r = _sale_return(owner, bill1, settlement="income", refund_amount=0, kept_amount=50000)
    assert r.status_code == 201, r.text
    r_ret = r.json()
    assert _khata(owner, waqas) == 400000
    assert _profit(owner) == 100000  # 50,000 (second phone) + 50,000 (the cut)
    d = _device(owner, d1)
    assert d["status"] == "in_stock" and Decimal(d["cost_price"]) == 526000
    assert _books(owner)["inventory"] == 526000

    # before the adjust: the second bill still shows all of it due; the khata already says 400,000
    b2 = owner.get(f"/api/v1/sales/{bill2['id']}").json()
    assert (b2["paid"], b2["status"]) == ("0.00", "open")
    side = owner.get(f"/api/v1/payments/lending/{waqas['id']}").json()["settle"]["in"]
    assert Decimal(side["amount"]) == 250000 and Decimal(side["from_returns"]) == 250000

    # ADR-209: "Adjust against bills" puts what the return left on bill 1 on bill 2
    r = owner.post(f"/api/v1/payments/settle/{waqas['id']}", json={})
    assert r.status_code == 200, r.text
    assert Decimal(r.json()["total"]) == 250000
    b1 = owner.get(f"/api/v1/sales/{bill1['id']}").json()
    b2 = owner.get(f"/api/v1/sales/{bill2['id']}").json()
    assert (b1["paid"], b1["status"]) == ("50000.00", "returned")  # the 50,000 cut stays on it
    assert (b2["paid"], b2["status"]) == ("250000.00", "partially_paid")
    assert Decimal(b2["total"]) - Decimal(b2["paid"]) == 400000 == _khata(owner, waqas)
    assert _profit(owner) == 100000 and _books(owner)["inventory"] == 526000  # nothing posted
    again = owner.post(f"/api/v1/payments/settle/{waqas['id']}", json={})
    assert again.status_code == 422 and again.json()["error"]["code"] == "nothing_to_settle"
    assert b2["moved_in"][0]["no"] == b1["no"] and b1["moved_out"][0]["no"] == b2["no"]

    # while the move stands, bill 2 is not deleted on its own; the check says why
    v = owner.post(f"/api/v1/sales/{bill2['id']}/void", json={"reason": "test"})
    assert v.status_code == 409 and v.json()["error"]["code"] == "sale_has_later_money"
    chk = owner.get(f"/api/v1/delete-check/sale/{bill2['id']}").json()
    assert any(b["code"] == "bill_moved" for b in chk["blockers"])

    # undo puts both bills back; adjusting again moves it again
    u = owner.post(f"/api/v1/payments/moved/{bill2['id']}/undo", json={})
    assert u.status_code == 200 and Decimal(u.json()["total"]) == 250000
    b1 = owner.get(f"/api/v1/sales/{bill1['id']}").json()
    b2 = owner.get(f"/api/v1/sales/{bill2['id']}").json()
    assert (b1["paid"], b2["paid"], b1["moved_out"], b2["moved_in"]) == (
        "300000.00",
        "0.00",
        None,
        None,
    )
    assert _khata(owner, waqas) == 400000
    assert owner.post(f"/api/v1/payments/settle/{waqas['id']}", json={}).status_code == 200

    # the return undone later: the bills and the khata still agree (500,000 + 400,000)
    ret = r_ret
    u = owner.post(f"/api/v1/returns/{ret['id']}/void", json={"reason": "entered by mistake"})
    assert u.status_code == 200, u.text
    b1 = owner.get(f"/api/v1/sales/{bill1['id']}").json()
    assert Decimal(b1["total"]) - Decimal(b1["returned_total"]) - Decimal(b1["paid"]) == 500000
    assert _khata(owner, waqas) == 900000 and _profit(owner) == 74000


def test_force_delete_of_the_bill_that_took_the_move(owner, cat):
    """ADR-165 + ADR-209: the owner deletes bill 2 with everything in the way — the move is taken
    back first, so bill 1 shows its 300,000 again and the khata says the shop owes Waqas 250,000."""
    sup, waqas = _supplier(owner), _customer(owner, "Waqas Discovery", "03214440001")
    d1 = _buy(owner, cat, sup, [A], cost=526000)["lines"][0]["device_id"]
    d2 = _buy(owner, cat, sup, [B], cost=600000)["lines"][0]["device_id"]
    bill1 = _sell(owner, waqas, [d1], price=550000, paid=300000)
    bill2 = _sell(owner, waqas, [d2], price=650000, paid=0)
    r = _sale_return(owner, bill1, settlement="income", refund_amount=0, kept_amount=50000)
    assert r.status_code == 201, r.text
    assert owner.post(f"/api/v1/payments/settle/{waqas['id']}", json={}).status_code == 200

    pv = owner.post(f"/api/v1/delete-check/force/sale/{bill2['id']}/preview")
    assert pv.status_code == 200, pv.text
    f = owner.post(f"/api/v1/delete-check/force/sale/{bill2['id']}", json={"reason": "demo entry"})
    assert f.status_code == 200, f.text
    b1 = owner.get(f"/api/v1/sales/{bill1['id']}").json()
    b2 = owner.get(f"/api/v1/sales/{bill2['id']}").json()
    assert (b1["paid"], b1["moved_out"], b2["status"]) == ("300000.00", None, "void")
    assert _khata(owner, waqas) == -250000
    assert _books(owner)["inventory"] == 526000 + 600000


def test_preview_and_khata_tell_it_as_the_flow_picture(owner, cat):
    """ADR-210: the return's preview and the khata lines carry the facts of the owner's flow picture
    — bill, paid, still due, the cut, what stays in the khata and what can pay the next bill; each
    khata line says what it was (bill, paid, returned, cut) — so the app can say it in words."""
    sup, waqas = _supplier(owner), _customer(owner, "Waqas Discovery", "03214440001")
    d1 = _buy(owner, cat, sup, [A], cost=526000)["lines"][0]["device_id"]
    d2 = _buy(owner, cat, sup, [B], cost=600000)["lines"][0]["device_id"]
    bill1 = _sell(owner, waqas, [d1], price=550000, paid=300000)
    bill2 = _sell(owner, waqas, [d2], price=650000, paid=0)
    body = {
        "invoice_id": bill1["id"],
        "line_ids": [bill1["lines"][0]["id"]],
        "settlement": "income",
        "refund_amount": 0,
        "kept_amount": 50000,
    }
    pv = owner.post("/api/v1/returns/sale/preview", json=body)
    assert pv.status_code == 200, pv.text
    p = pv.json()
    got = {k: Decimal(p[k]) for k in ("amount", "bill_paid", "bill_due_before", "paid_for_it")}
    assert got == {
        "amount": 550000,
        "bill_paid": 300000,
        "bill_due_before": 250000,
        "paid_for_it": 300000,
    }
    assert (Decimal(p["kept"]), Decimal(p["refund"]), Decimal(p["left_in_khata"])) == (
        50000,
        0,
        250000,
    )
    assert Decimal(p["can_adjust"]) == 250000  # bill 2 is open: the 250,000 can pay it
    k = p["khata"][0]
    assert (Decimal(k["before"]), Decimal(k["after"])) == (900000, 400000)
    assert (Decimal(p["margin_back"]), Decimal(p["retained_income"]), Decimal(p["profit"])) == (
        -24000,
        50000,
        26000,
    )
    # the preview changed nothing
    assert _khata(owner, waqas) == 900000

    assert (
        _sale_return(
            owner, bill1, **{x: body[x] for x in ("settlement", "refund_amount", "kept_amount")}
        ).status_code
        == 201
    )
    rows = owner.get(f"/api/v1/ledger/parties/{waqas['id']}/statement").json()["rows"]
    said = [(r["say"]["what"], r["say"]["ref"], Decimal(r["balance"])) for r in rows]
    assert said == [
        ("sale", bill1["no"], 550000),
        ("paid_at_sale", bill1["no"], 250000),
        ("sale", bill2["no"], 900000),
        ("returned", bill1["no"], 350000),
        ("return_cut", bill1["no"], 400000),
    ]
    assert rows[0]["say"]["item"] and rows[3]["say"]["item"] == rows[0]["say"]["item"]
