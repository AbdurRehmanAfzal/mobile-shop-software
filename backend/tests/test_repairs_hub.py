"""The repairs screen in one place (ADR-181): the list with its filters, customers, the shop's people,
the len-den with how it was paid, a payment put on a repair bill, and the statistics — every figure
the same as the books'."""

from decimal import Decimal

from tests.conftest import login
from tests.test_devices import _stock
from tests.test_purchases import _party

R = "/api/v1/repairs"
ONLINE = {"method": "online", "bank": "HBL", "reference": "TID-77"}


def _money(owner, **q):
    r = owner.get(f"{R}/money", params=q)
    assert r.status_code == 200, r.text
    return r.json()


def _setup(owner):
    cus = _party(owner, name="Ahmed Khan", phone="03219876543", kinds=("customer",))
    lab = _party(owner, name="Ali Lab", phone="03004440001", kinds=("technician",))
    return cus, lab


def _job(owner, cus, **extra):
    r = owner.post(
        R,
        json={
            "party_id": cus["id"],
            "device_desc": "Dell Latitude 5490",
            "device_type": "laptop",
            "fault_codes": ["screen"],
            "fault_text": "lines",
            "estimate": 9000,
            **extra,
        },
    )
    assert r.status_code == 201, r.text
    return r.json()


def _balance(owner, pid):
    return Decimal(str(owner.get(f"/api/v1/parties/{pid}").json()["balance"]))


def _full_job(owner, cus, lab):
    """advance 2,000 online → the lab 4,000 (1,000 by cheque) → bill 9,000, 3,000 cash"""
    j = _job(owner, cus, advance=2000, payment=ONLINE)
    t = owner.post(f"{R}/{j['id']}/lab", json={"lab_party_id": lab["id"], "quoted_cost": 4000})
    assert t.status_code == 201, t.text
    b = owner.post(
        f"{R}/{j['id']}/lab/{t.json()['id']}/back",
        json={
            "outcome": "fixed",
            "final_cost": 4000,
            "paid_now": 1000,
            "payment": {"method": "cheque", "bank": "MCB", "reference": "001122"},
        },
    )
    assert b.status_code == 200, b.text
    d = owner.post(f"{R}/{j['id']}/deliver", json={"labour": 9000, "paid": 3000})
    assert d.status_code == 200, d.text
    return j


def test_the_list_and_its_filters(owner, other_owner, cat):
    cus, lab = _setup(owner)
    a = _job(owner, cus, promised_at="2020-01-01")
    b = _job(owner, cus, device_desc="Apple Watch SE", device_type="watch")
    dev = _stock(owner, cat)
    own = owner.post(R, json={"device_id": dev["id"], "fault_codes": ["battery"]}).json()
    owner.post(
        f"{R}/{b['id']}/lab", json={"lab_party_id": lab["id"], "expected_back": "2020-01-02"}
    )
    d = owner.get(f"{R}/board").json()
    assert d["counts"] == {
        "open": 3,
        "shop": 2,
        "lab": 1,
        "ready": 0,
        "late": 2,
        "done": 0,
        "unfixed": 0,
        "all": 3,
    }
    assert d["sides"] == {"customer": 2, "own": 1}
    rows = {r["no"]: r for r in d["rows"]}
    assert rows[a["no"]]["overdue"] and rows[a["no"]]["device_type"] == "laptop"
    assert rows[b["no"]]["at_lab"] and rows[b["no"]]["lab_name"] == "Ali Lab"
    assert rows[b["no"]]["lab_late"]
    # the shop's own unit: its type from stock, nobody owes for it
    assert rows[own["no"]]["side"] == "own" and rows[own["no"]]["device_type"] == "phone"
    assert rows[own["no"]]["due"] == "0.00"
    only = lambda **q: [r["no"] for r in owner.get(f"{R}/board", params=q).json()["rows"]]
    assert only(side="own") == [own["no"]]
    assert only(view="lab") == [b["no"]] and only(lab_id=lab["id"], view="all") == [b["no"]]
    assert only(q="latitude") == [a["no"]]
    assert set(only(party_id=cus["id"])) == {a["no"], b["no"]}
    # one deleted as a mistake is nowhere, also not in the statistics
    owner.post(f"{R}/{a['id']}/cancel", json={"reason": "by mistake"})
    assert owner.get(f"{R}/board?view=all").json()["counts"]["all"] == 2
    assert owner.get(f"{R}/stats").json()["counts"]["came"] == 2
    assert other_owner.get(f"{R}/board?view=all").json()["total"] == 0
    assert other_owner.get(f"{R}/customers").json() == []


def test_len_den_says_how_each_rupee_was_paid(owner):
    cus, lab = _setup(owner)
    j = _full_job(owner, cus, lab)
    m = _money(owner)
    assert (m["to_get"], m["to_give"]) == ("4000.00", "3000.00")
    assert (m["came_in"], m["went_out"]) == ("5000.00", "1000.00")
    by = {e["kind"]: e for e in m["entries"]}
    assert by["repair_advance"]["method"] == "online" and by["repair_advance"]["bank"] == "HBL"
    assert by["repair_advance"]["reference"] == "TID-77"
    assert by["repair_bill"]["method"] == "cash" and by["repair_bill"]["amount"] == "3000.00"
    assert by["repair_lab"]["method"] == "cheque" and by["repair_lab"]["amount"] == "-1000.00"
    assert by["repair_lab"]["party_name"] == "Ali Lab" and by["repair_lab"]["no"] == j["no"]
    assert {x["method"]: (x["in"], x["out"]) for x in m["methods"]} == {
        "cash": ("3000.00", "0.00"),
        "cheque": ("0.00", "1000.00"),
        "online": ("2000.00", "0.00"),
    }
    # what is left equals both khatas
    assert _balance(owner, cus["id"]) == 4000 and _balance(owner, lab["id"]) == -3000
    c = owner.get(f"{R}/customers").json()
    assert len(c) == 1 and c[0]["due"] == "4000.00" and c[0]["billed"] == "9000.00"


def test_a_payment_put_on_a_repair_bill_and_taken_back(owner):
    cus, lab = _setup(owner)
    j = _full_job(owner, cus, lab)
    pay = lambda amount: owner.post(
        "/api/v1/payments",
        json={
            "party_id": cus["id"],
            "direction": "in",
            "amount": amount,
            "payment": ONLINE,
            "allocations": [{"document_type": "repair", "document_id": j["id"], "amount": amount}],
        },
    )
    assert pay(4001).status_code == 422  # more than is left on it
    r = pay(1500)
    assert r.status_code == 201, r.text
    assert r.json()["allocations"][0]["document_no"] == j["no"]
    assert owner.get(f"{R}/{j['id']}").json()["paid"] == "6500.00"
    m = _money(owner)
    assert m["to_get"] == "2500.00" and m["came_in"] == "6500.00"
    assert next(e for e in m["entries"] if e["kind"] == "paid_bill")["no"] == j["no"]
    assert _balance(owner, cus["id"]) == 2500
    # taken back: the repair is open again for the same amount
    v = owner.post(f"/api/v1/payments/{r.json()['id']}/void", json={"reason": "wrong person"})
    assert v.status_code == 200, v.text
    assert owner.get(f"{R}/{j['id']}").json()["paid"] == "5000.00"
    assert _money(owner)["to_get"] == "4000.00" and _balance(owner, cus["id"]) == 4000
    # money taken on the khata without naming the repair lessens it too, and once only
    owner.post("/api/v1/payments", json={"party_id": cus["id"], "direction": "in", "amount": 1000})
    assert _money(owner)["to_get"] == "3000.00"
    # the lab's khata paid from the same screen
    p = owner.post(
        "/api/v1/payments",
        json={"party_id": lab["id"], "direction": "out", "amount": 3000, "allocations": []},
    )
    assert p.status_code == 201
    m = _money(owner)
    assert m["to_give"] == "0.00" and m["went_out"] == "4000.00"
    assert _balance(owner, lab["id"]) == 0


def test_a_repair_bill_takes_only_its_own_customers_money(owner, other_owner):
    cus, lab = _setup(owner)
    j = _full_job(owner, cus, lab)
    stranger = _party(owner, name="Bilal", phone="03111111111", kinds=("customer",))
    theirs = _party(other_owner, name="Other", phone="03222222222", kinds=("customer",))
    body = {
        "direction": "in",
        "amount": 100,
        "allocations": [{"document_type": "repair", "document_id": j["id"], "amount": 100}],
    }
    r = owner.post("/api/v1/payments", json={"party_id": stranger["id"], **body})
    assert r.status_code == 404
    r = other_owner.post("/api/v1/payments", json={"party_id": theirs["id"], **body})
    assert r.status_code == 404
    # a repair not given back yet has no bill to pay
    open_ = _job(owner, cus)
    body["allocations"][0]["document_id"] = open_["id"]
    assert owner.post("/api/v1/payments", json={"party_id": cus["id"], **body}).status_code == 422


def test_an_advance_taken_back_leaves_the_till_as_it_was(owner):
    cus, _lab = _setup(owner)
    j = _job(owner, cus, advance=500)
    owner.post(f"{R}/{j['id']}/cancel", json={"reason": "by mistake"})
    m = _money(owner)
    assert m["came_in"] == "0.00" and [e["undone"] for e in m["entries"]].count(True) == 1


def test_statistics_are_the_audits(owner, cat):
    cus, lab = _setup(owner)
    _full_job(owner, cus, lab)
    owner.post(R, json={"device_id": _stock(owner, cat)["id"], "fault_codes": ["battery"]})
    s = owner.get(f"{R}/stats").json()
    assert s["sides"] == {"customer": 1, "own": 1}
    assert {k["kind"]: k["count"] for k in s["kinds"]} == {"laptop": 1, "phone": 1}
    assert s["customers"][0]["name"] == "Ahmed Khan"
    assert s["money"]["income"] == "9000.00" and s["money"]["profit"] == "5000.00"
    a = owner.get("/api/v1/shop-audit/repairs").json()
    assert Decimal(str(a["money"]["profit"])) == 5000


def test_what_was_written_is_corrected(owner, cat):
    cus, _lab = _setup(owner)
    j = _job(owner, cus)
    me = owner.get(f"{R}/staff").json()["people"][0]
    r = owner.patch(
        f"{R}/{j['id']}",
        json={"device_desc": "HP 840 G5", "imei": "5CG123", "technician_id": me["id"]},
    )
    assert r.status_code == 200, r.text
    assert r.json()["device_desc"] == "HP 840 G5" and r.json()["technician_id"] == me["id"]
    st = owner.get(f"{R}/staff").json()
    assert st["nobody"] == 0 and st["people"][0]["open"] == 1
    # the shop's own unit keeps its name from stock
    own = owner.post(R, json={"device_id": _stock(owner, cat)["id"], "fault_codes": []}).json()
    r = owner.patch(f"{R}/{own['id']}", json={"device_desc": "Something else"})
    assert r.json()["device_desc"] == own["device_desc"]
    bad = owner.patch(
        f"{R}/{j['id']}", json={"technician_id": "00000000-0000-0000-0000-000000000001"}
    )
    assert bad.status_code == 404


def test_who_sees_what(client, owner):
    cus, lab = _setup(owner)
    _full_job(owner, cus, lab)
    for role, phone in (("salesman", "03331110001"), ("technician", "03331110002")):
        r = owner.post(
            "/api/v1/staff",
            json={"name": role, "phone": phone, "password": "secret123", "role": role},
        )
        assert r.status_code == 201, r.text
    sale = login(client, "03331110001", "secret123")
    tech = login(client, "03331110002", "secret123")
    m = sale.get(f"{R}/money").json()
    # what a lab got is a cost
    assert m["to_get"] == "4000.00" and m["to_give"] is None and m["went_out"] is None
    assert all(e["side"] == "in" for e in m["entries"]) and len(m["owed"]) == 1
    assert sale.get(f"{R}/stats").status_code == 403
    assert tech.get(f"{R}/board").status_code == 200
    assert tech.get(f"{R}/money").status_code == 403
    assert tech.get(f"{R}/customers").status_code == 403
