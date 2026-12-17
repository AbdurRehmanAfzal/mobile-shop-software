"""Mock-up 21 (owner 2026-11-25): a person's khata beside its statement — their phones and where each
is now, by model, money by channel, the old balance, the promised date; and the A4 report. Every
figure is checked against the documents it is read from; cost only for owner / manager."""

import datetime as dt

from app.core.clock import today as shop_today
from tests.conftest import login
from tests.test_returns_audit import A, B, C, _buy, _customer, _sell, _supplier


def _setup(owner, cat):
    sup = _supplier(owner)
    p = _buy(owner, cat, sup, [A, B, C], cost=50000, paid=100000)  # 50,000 left on the khata
    a, b, c = (ln["device_id"] for ln in p["lines"])
    _sell(owner, _customer(owner), [a], price=56000)  # profit 6,000
    r = owner.post(
        "/api/v1/returns/purchase", json={"purchase_id": p["id"], "line_ids": [p["lines"][2]["id"]]}
    )
    assert r.status_code == 201, r.text
    r = owner.post(
        "/api/v1/payments",
        json={"party_id": sup["id"], "direction": "out", "amount": 20000, "method": "bank"},
    )
    assert r.status_code == 201, r.text
    r = owner.post(
        f"/api/v1/ledger/parties/{sup['id']}/opening-balance",
        json={"amount": 7000, "party_owes": False, "memo": "old diary"},
    )
    assert r.status_code == 201, r.text
    due = (shop_today() + dt.timedelta(days=3)).isoformat()
    r = owner.post(
        "/api/v1/payments",
        json={
            "party_id": sup["id"],
            "direction": "out",
            "amount": 4000,
            "purpose": "lending",
            "due_date": due,
        },
    )
    assert r.status_code == 201, r.text
    return sup, p, (a, b, c), due


def test_units_models_and_stock(owner, cat):
    sup, _p, (a, b, c), _due = _setup(owner, cat)
    k = owner.get(f"/api/v1/parties/{sup['id']}/khata").json()
    by = {u["device_id"]: u for u in k["units"]}
    assert (
        by[a]["state"] == "sold"
        and by[a]["sold_for"] == "56000.00"
        and by[a]["profit"] == "6000.00"
    )
    assert (
        by[b]["state"] == "in_shop" and by[b]["cost"] == "50000.00" and by[b]["days_in_shop"] == 0
    )
    assert by[c]["state"] == "returned"
    s = k["stock"]
    assert s["bought"] == 3 and s["in_shop"] == {"count": 1, "cost": "50000.00"}
    assert (
        s["sold"]["count"] == 1
        and s["sold"]["value"] == "56000.00"
        and s["sold"]["profit"] == "6000.00"
    )
    assert s["returned"]["count"] == 1 and s["dearest"]["device_id"] == b
    # the stock card's profit is the shop audit's own (journey)
    j = owner.get(f"/api/v1/shop-audit/parties/{sup['id']}/journey").json()
    assert j["bought"]["sourced_profit"] == s["sold"]["profit"]
    (m,) = k["models"]
    assert (m["bought"], m["in_shop"], m["sold"], m["returned"]) == (3, 1, 1, 1)
    assert m["total_cost"] == "150000.00" and m["highest_cost"] == "50000.00"


def test_channels_old_balance_promise(owner, cat):
    sup, _p, _ids, due = _setup(owner, cat)
    k = owner.get(f"/api/v1/parties/{sup['id']}/khata").json()
    ch = {c["method"]: c for c in k["channels"]}
    # 100,000 in cash at the purchase, then 20,000 by bank and 4,000 len-den in cash
    assert ch["cash"]["out"] == "104000.00" and ch["bank"]["out"] == "20000.00"
    assert k["money_out"] == "124000.00" and k["money_in"] == "0.00"
    assert k["old_balance"] == "-7000.00"
    assert k["promise"]["date"] == due and len(k["promise"]["entries"]) == 1
    assert {x["method"] for x in k["payments"]} == {"bank", "cash"}
    assert k["balance"] == owner.get(f"/api/v1/parties/{sup['id']}").json()["balance"]


def test_report_and_cost_hiding(owner, client, cat):
    sup, p, _ids, _due = _setup(owner, cat)
    r = owner.get(f"/api/v1/parties/{sup['id']}/khata-report?lang=en&profit=true")
    assert r.status_code == 200
    t = r.text
    assert "Khata statement" in t and p["no"] in t and "Money by channel" in t and "Bank" in t
    assert "Every phone, where it is now" in t and "Profit" in t and "6,000" in t
    r = owner.get(f"/api/v1/parties/{sup['id']}/khata-report?lang=ur&sections=ledger")
    assert r.status_code == 200 and 'dir="rtl"' in r.text and "رقم کس ذریعے سے" not in r.text
    day = shop_today().isoformat()
    r = owner.get(f"/api/v1/parties/{sup['id']}/khata-report?lang=en&date_from={day}&date_to={day}")
    assert r.status_code == 200 and day in r.text

    owner.post(
        "/api/v1/staff",
        json={"name": "Ali", "phone": "03211234567", "password": "secret123", "role": "salesman"},
    )
    ali = login(client, "03211234567")
    k = ali.get(f"/api/v1/parties/{sup['id']}/khata").json()
    assert k["stock"]["in_shop"]["cost"] is None and k["stock"]["sold"]["profit"] is None
    assert all(u["cost"] is None and u["profit"] is None for u in k["units"])
    assert k["money_out"] is None and all(c["out"] is None for c in k["channels"])
    assert k["old_balance"] is None and k["stock"]["dearest"] is None
    t = ali.get(f"/api/v1/parties/{sup['id']}/khata-report?lang=en&profit=true").text
    assert "Profit" not in t and "Cost" not in t


def test_the_reader_hides_columns_of_the_report(owner, client, cat):
    """ADR-166: a column the reader leaves out is not in the page at all — head and cells — so a
    dealer looking on, a print or a PDF never shows it"""
    sup, p, _ids, _due = _setup(owner, cat)
    url = f"/api/v1/parties/{sup['id']}/khata-report?lang=en&profit=true"
    full = owner.get(url).text
    assert "<th class='n'>Cost</th>" in full and "<th class='n'>Sold for</th>" in full
    assert "They owe more (debit)" in full and "<th class='n'>Balance</th>" in full
    t = owner.get(url + "&hide=models.cost,units.cost,units.profit,ledger.running").text
    assert "<th class='n'>Cost</th>" not in t and "<th class='n'>Profit</th>" not in t
    assert "<th class='n'>Balance</th>" not in t
    assert "<th class='n'>Sold for</th>" in t and "They owe more (debit)" in t
    assert "50,000" not in t.split("Every phone, where it is now")[1].split("Every entry")[0]
    # every line still has as many cells as the head has columns
    units = t.split("Every phone, where it is now")[1].split("</table>")[0]
    first = units.split("<tbody>")[1].split("</tr>")[0]
    assert units.count("</th>") == first.count("<td") and "Sold for" in units
    # hiding one table's column leaves the other tables alone
    t = owner.get(url + "&hide=channels.out").text
    assert "<th class='n'>Paid</th>" not in t and "<th class='n'>Received</th>" in t
    assert "<th class='n'>Cost</th>" in t
    # a name that is no column changes nothing; a strange value is refused
    assert owner.get(url + "&hide=units.nothing,what.ever").text == full
    assert owner.get(url + "&hide=<script>").status_code == 422
    # hiding never shows more: a login without cost still gets no cost
    owner.post(
        "/api/v1/staff",
        json={"name": "Ali", "phone": "03211234567", "password": "secret123", "role": "salesman"},
    )
    ali = login(client, "03211234567")
    assert "Cost" not in ali.get(url + "&hide=units.bill").text
    assert p["no"] not in ali.get(url + "&hide=units.bill,ledger.what").text


def _rows(page):
    return page.split("Every phone, where it is now")[1].split("</table>")[0]


def test_only_the_phones_in_the_shop_with_their_facts(owner, cat):
    """ADR-186: the report for one state only, every fact of the phone, and the totals"""
    sup, _p, (_a, b, _c), _due = _setup(owner, cat)
    r = owner.patch(
        f"/api/v1/devices/{b}", json={"ram_gb": 8, "battery_health": 91, "location": "Shelf 4"}
    )
    assert r.status_code == 200, r.text
    url = f"/api/v1/parties/{sup['id']}/khata-report?lang=en"
    full = _rows(owner.get(url).text)
    assert all(x in full for x in (A, B, C)) and "Total · 3" in full
    assert "8GB RAM" in full and "91%" in full and "Shelf 4" in full
    page = owner.get(url + "&state=in_shop").text
    t = _rows(page)
    assert B in t and A not in t and C not in t
    assert "Total · 1" in t and "Only these phones" in page and "Sold for" not in t
    # the model table counts only those phones too
    models = page.split("Phones by brand and model")[1].split("</table>")[0]
    assert "<td class='n'>3</td>" not in models
    sold = _rows(owner.get(url + "&state=sold").text)
    assert A in sold and B not in sold and "56,000" in sold
    back = _rows(owner.get(url + "&state=returned,sold").text)
    assert A in back and C in back and B not in back
    # the reader leaves the battery and the shelf out
    t = _rows(owner.get(url + "&hide=units.battery,units.shelf").text)
    assert "91%" not in t and "Shelf 4" not in t and "8GB RAM" in t
    assert owner.get(url + "&state=<x>").status_code == 422


def test_the_persons_own_tally_sheet(owner, client, cat):
    """ADR-186: the same sheet as the shop's, for one dealer or customer"""
    sup, _p, (_a, _b, _c), _due = _setup(owner, cat)
    url = f"/api/v1/exports/parties/{sup['id']}/stock-tally?lang=en"
    t = owner.get(url + "&state=in_shop").text
    assert "Stock tally sheet" in t and sup["name"] in t and "Counted by" in t
    assert B in t and A not in t and C not in t and "50,000" in t
    assert all(x in owner.get(url).text for x in (A, B, C))
    off = owner.get(url + "&state=in_shop&hide=cost,paid,left,balance,found,note").text
    assert "50,000" not in off and "Found" not in off and "To give" not in off
    head, *rows = owner.get(url + "&state=sold&format=csv").text.lstrip("\ufeff").splitlines()
    assert "Cost" in head and "Sold for" in head and len(rows) == 1 and A in rows[0]
    assert owner.get(url + "&format=xlsx").status_code == 200
    m = owner.get(url + "&format=csv&rmsg=en&rnocost=1").json()
    assert m["has_cost"] and "Cost" not in m["text"] and "Paid" not in m["text"]
    # a customer: the phones they bought
    cust = next(p for p in owner.get("/api/v1/parties").json() if "customer" in p["kinds"])
    t = owner.get(f"/api/v1/exports/parties/{cust['id']}/stock-tally?lang=ur&state=sold_to").text
    assert A in t and "56,000" in t and 'dir="rtl"' in t
    owner.post(
        "/api/v1/staff",
        json={"name": "Ali", "phone": "03211234567", "password": "secret123", "role": "salesman"},
    )
    ali = login(client, "03211234567").get(url)
    assert ali.status_code == 200 and "Cost" not in ali.text and "50,000" not in ali.text
    assert owner.get(url.replace(sup["id"], "0" * 8 + sup["id"][8:])).status_code == 404


def test_printed_time_is_the_shops(owner, cat):
    """the sheet said 07:15 when the shop's clock said 12:15 (the server's clock is UTC)"""
    from app.core.clock import now

    day = {now().strftime("%d-%m-%Y %I:")}
    t = owner.get("/api/v1/exports/stock-tally?format=pdf&lang=en").text
    day.add(now().strftime("%d-%m-%Y %I:"))
    assert any(d in t for d in day)
