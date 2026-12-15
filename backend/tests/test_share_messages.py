"""ADR-180: the ready WhatsApp message of a document, a person and a report — the figures are the
document's, the cost and the profit never leak, and a report's message is its own totals."""

import csv
import io
import uuid

import pytest

from app.modules.share.words import METHODS, REPORTS, F, W
from tests.conftest import login
from tests.test_returns_ledger import IMEIS, _setup

S = "/api/v1/share/message"


def _msg(c, kind, id_, lang="en"):
    r = c.get(S, params={"kind": kind, "id": id_, "lang": lang})
    assert r.status_code == 200, r.text
    return r.json()


def _people(owner):
    return {p["name"]: p for p in owner.get("/api/v1/parties").json()}


def test_every_word_is_in_three_languages():
    for table in (W, METHODS, REPORTS, F):
        for key, words in table.items():
            assert len(words) == 3 and all(words), key
    for key, (en, ur, roman) in W.items():
        assert en.count("{") == ur.count("{") == roman.count("{"), key


def test_a_sale_bill(owner, cat):
    _setup(owner, cat)
    bills = {s["party_name"]: s for s in owner.get("/api/v1/sales").json()}
    s = bills["City Mobile"]
    m = _msg(owner, "sale", s["id"])
    assert m["name"] == "City Mobile" and m["phone"] == "03004441111"
    t = m["text"]
    assert t.startswith("*Test Mobile*") and "Assalam-o-Alaikum City Mobile" in t
    assert s["no"] in t and IMEIS[2] in t and "Samsung" in t and "35,000" in t
    assert "30,000" not in t and "rofit" not in t  # never what the shop paid or earned
    assert "آپ کا بل" in _msg(owner, "sale", s["id"], "ur")["text"]
    assert "Aap ka bill" in _msg(owner, "sale", s["id"], "roman")["text"]


def test_a_purchase_is_for_those_who_see_cost(client, owner, cat):
    _setup(owner, cat)
    pur = owner.get("/api/v1/purchases").json()[0]
    t = _msg(owner, "purchase", pur["id"])["text"]
    assert pur["no"] in t and "42,000" in t and "20,000" in t and IMEIS[0] in t
    owner.post(
        "/api/v1/staff",
        json={"name": "Bilal", "phone": "03211112222", "password": "secret123", "role": "salesman"},
    )
    sm = login(client, "03211112222")
    assert sm.get(S, params={"kind": "purchase", "id": pur["id"]}).status_code == 403
    rets = owner.get("/api/v1/returns").json()
    back = next(r for r in rets if r["kind"] == "purchase")
    assert "We returned this to you" in _msg(owner, "return", back["id"])["text"]
    assert sm.get(S, params={"kind": "return", "id": back["id"]}).status_code == 403
    sold = next(r for r in rets if r["party_name"] == "City Mobile")
    t = _msg(sm, "return", sold["id"])["text"]
    assert "35,000" in t and "34,000" in t and "1,000" in t and sold["document_no"] in t


def test_a_payment_and_a_khata(owner, cat):
    c = owner.post(
        "/api/v1/parties", json={"name": "Imran", "phone": "03331234567", "kinds": ["customer"]}
    ).json()
    owner.post(
        f"/api/v1/ledger/parties/{c['id']}/opening-balance",
        json={"amount": 9000, "party_owes": True},
    ).raise_for_status()
    assert "Rs. 9,000" in _msg(owner, "party", c["id"])["text"]
    pay = owner.post(
        "/api/v1/payments",
        json={"party_id": c["id"], "direction": "in", "amount": 4000, "method": "easypaisa"},
    )
    assert pay.status_code == 201, pay.text
    t = _msg(owner, "payment", pay.json()["id"])["text"]
    assert "We received *Rs. 4,000* from you" in t and "Easypaisa" in t
    assert "Your khata now: Rs. 5,000 (you have to pay)" in t
    t = _msg(owner, "party", c["id"])["text"]
    assert "*Rs. 5,000*" in t and "Last payment: Rs. 4,000" in t and "Please pay" in t
    owner.post(
        "/api/v1/payments", json={"party_id": c["id"], "direction": "in", "amount": 5000}
    ).raise_for_status()
    t = _msg(owner, "party", c["id"], "roman")["text"]
    assert "Aap ka khata saaf hai" in t and "adaigi kar dein" not in t


def test_open_bills_are_named_in_a_khata(owner, cat):
    _setup(owner, cat)
    s = owner.post(
        "/api/v1/sales",
        json={
            "party_id": _people(owner)["Ahmed Khan"]["id"],
            "misc": [{"description": "Cover", "qty": 2, "unit_price": 4000}],
            "paid": 1000,
        },
    )
    assert s.status_code == 201, s.text
    t = _msg(owner, "party", s.json()["party_id"])["text"]
    assert "Bills still to be paid" in t and s.json()["no"] in t and "7,000" in t


def test_another_shop_gets_nothing(owner, other_owner, cat):
    _setup(owner, cat)
    s = owner.get("/api/v1/sales").json()[0]
    pid = _people(owner)["Ahmed Khan"]["id"]
    assert other_owner.get(S, params={"kind": "sale", "id": s["id"]}).status_code == 404
    assert other_owner.get(S, params={"kind": "party", "id": pid}).status_code == 404
    for kind in ("purchase", "return", "payment", "loan", "repair", "lab", "plan", "item"):
        r = owner.get(S, params={"kind": kind, "id": str(uuid.uuid4())})
        assert r.status_code == 404, kind


def test_a_repair_a_loan_and_an_item(owner, cat):
    _setup(owner, cat)
    who = _people(owner)
    j = owner.post(
        "/api/v1/repairs",
        json={
            "party_id": who["Ahmed Khan"]["id"],
            "device_desc": "Vivo Y20",
            "fault_text": "Screen broken",
            "estimate": 3000,
            "advance": 500,
        },
    )
    assert j.status_code == 201, j.text
    t = _msg(owner, "repair", j.json()["id"])["text"]
    assert "Vivo Y20" in t and "Screen broken" in t and "3,000" in t and "500" in t
    dev = next(d for d in owner.get("/api/v1/devices", params={"status": "in_stock"}).json())
    ln = owner.post(
        "/api/v1/loans",
        json={
            "device_id": dev["id"],
            "party_id": who["City Mobile"]["id"],
            "expected_back_at": "2020-01-01",
        },
    )
    if ln.status_code == 201:  # a past date may be refused
        assert "amanat" in _msg(owner, "loan", ln.json()["id"])["text"]
    it = owner.post(
        "/api/v1/accessories", json={"name": "Fast charger", "price": 1500, "cost": 900, "qty": 5}
    )
    assert it.status_code == 201, it.text
    t = _msg(owner, "item", it.json()["id"])["text"]
    assert "Fast charger" in t and "1,500" in t and "900" not in t


REPORTS_ = [
    "/api/v1/exports/stock",
    "/api/v1/exports/parties",
    "/api/v1/exports/sales",
    "/api/v1/exports/purchases",
    "/api/v1/exports/expenses",
    "/api/v1/exports/day",
    "/api/v1/exports/khata",
    "/api/v1/exports/profit-loss",
    "/api/v1/exports/top-sellers",
    "/api/v1/exports/stock-summary",
    "/api/v1/exports/stock-cost",
    "/api/v1/exports/stock-tally",
    "/api/v1/exports/stock-ageing",
    "/api/v1/exports/old-stock-entries",
    "/api/v1/exports/forecast",
    "/api/v1/bills-hub/bills/sheet",
    "/api/v1/bills-hub/sales/sheet",
    "/api/v1/bills-hub/purchases/sheet",
]


@pytest.mark.parametrize("path", REPORTS_)
def test_every_report_has_its_message(owner, cat, path):
    _setup(owner, cat)
    for lang in ("en", "ur", "roman"):
        q = {"format": "csv", "rmsg": lang, "lang": "ur" if lang == "ur" else "en"}
        r = owner.get(path, params=q)
        assert r.status_code == 200, r.text
        assert set(r.json()) == {"text", "name", "phone", "has_cost"}
        assert r.json()["text"].startswith("*Test Mobile*")


PAGES = [
    "/api/v1/reports/overview/export?date_from=2026-01-01&date_to=2030-01-01",
    "/api/v1/repairs/report?date_from=2026-01-01&date_to=2030-01-01",
    "/api/v1/repairs/labs/report?date_from=2026-01-01",
    "/api/v1/shop-audit/report?date_from=2026-01-01&date_to=2026-12-31",
    "/api/v1/returns/ledger/sheet?side=sale",
]


@pytest.mark.parametrize("path", PAGES)
def test_the_long_reports_too(owner, cat, path):
    _setup(owner, cat)
    r = owner.get(f"{path}&format=pdf&lang=en&rmsg=en")
    assert r.status_code == 200, r.text
    assert "*Test Mobile*" in r.json()["text"]


def test_the_total_row_is_not_added_twice(owner, cat):
    """the udhaar list ends with its own total: the page and the message say it once"""
    for name, phone, amount in (("Ali", "03001111111", 300), ("Babar", "03001111112", 700)):
        p = owner.post(
            "/api/v1/parties", json={"name": name, "phone": phone, "kinds": ["customer"]}
        ).json()
        owner.post(
            f"/api/v1/ledger/parties/{p['id']}/opening-balance",
            json={"amount": amount, "party_owes": True},
        )
    q = {"lang": "en"}
    page = owner.get("/api/v1/exports/khata", params={**q, "format": "pdf"}).text
    assert "1,000" in page and "2,000" not in page
    t = owner.get("/api/v1/exports/khata", params={**q, "format": "csv", "rmsg": "en"}).json()
    assert "I will get: Rs. 1,000" in t["text"] and "Entries: 2" in t["text"]
    assert t["phone"] is None


def test_a_deleted_bill_is_not_in_the_total(owner, cat):
    _setup(owner, cat)
    ids = []
    for price in (111, 222, 400):
        s = owner.post(
            "/api/v1/sales",
            json={
                "misc": [{"description": "Cover", "qty": 1, "unit_price": price}],
                "paid": price,
            },
        )
        ids.append(s.json()["id"])
    owner.post(f"/api/v1/sales/{ids[0]}/void", json={"reason": "by mistake"}).raise_for_status()
    q = {"lang": "en", "format": "csv"}
    rows = list(
        csv.DictReader(io.StringIO(owner.get("/api/v1/exports/sales", params=q).text.lstrip("﻿")))
    )
    want = sum(float(r["Total"]) for r in rows if r["Status"] != "void")
    t = owner.get("/api/v1/exports/sales", params={**q, "rmsg": "en"}).json()["text"]
    assert f"Total: Rs. {want:,.0f}" in t


def test_cost_and_profit_are_left_out_when_asked(owner, cat):
    _setup(owner, cat)
    q = {"format": "csv", "rmsg": "en", "lang": "en"}
    r = owner.get("/api/v1/exports/day", params=q).json()
    assert r["has_cost"] and "Profit:" in r["text"] and "Total sold: Rs." in r["text"]
    r = owner.get("/api/v1/exports/day", params={**q, "rnocost": 1}).json()
    assert r["has_cost"] and "Profit" not in r["text"] and "Total sold: Rs." in r["text"]
    s = owner.get("/api/v1/exports/stock", params={**q, "status": "all", "rnocost": 1}).json()
    assert s["has_cost"] and "Cost" not in s["text"]


def test_a_persons_statement_goes_to_that_person(owner, cat):
    _setup(owner, cat)
    p = _people(owner)["Rehman Traders"]
    for what in ("statement", "ledger"):
        r = owner.get(
            f"/api/v1/exports/parties/{p['id']}/{what}",
            params={"format": "csv", "rmsg": "en", "lang": "en"},
        ).json()
        assert r["phone"] == p["phone"] and "Khata of: Rehman Traders" in r["text"]
        assert "Balance now: -Rs. 18,000" in r["text"]


def test_the_audit_report_sends_its_facts_not_a_sum_of_them(owner, cat):
    _setup(owner, cat)
    page = owner.get("/api/v1/shop-audit/report?sections=summary&format=pdf")
    assert page.status_code == 200, page.text
    assert ">Total<" not in page.text
    r = owner.get("/api/v1/shop-audit/report?sections=summary&format=pdf&rmsg=en").json()
    assert "Net sales: Rs." in r["text"] and "Net profit" in r["text"]
    assert "· Value" not in r["text"] and r["has_cost"]
    less = owner.get(
        "/api/v1/shop-audit/report?sections=summary&format=pdf&rmsg=en&rnocost=1"
    ).json()
    assert "Net sales" in less["text"]
    assert "profit" not in less["text"].lower() and "at cost" not in less["text"].lower()
