"""2026-11-30 (ADR-153): the cash book as a report page. The Cash & bank screen made its own CSV
and printed the screen itself — neither works in the Android app; the book now comes from the
server like every other report (PDF, Excel, CSV, print), with the same rows the screen shows."""

from tests.conftest import login
from tests.test_crud import _party
from tests.test_payments import _sale
from tests.test_reports_owner import A


def test_cash_book_report_has_the_books_rows(client, owner, cat):
    cust = _party(owner, name="Ahmed Khan", phone="03219876543", kinds=("customer",))
    _sale(owner, cat, cust, A, 50000, 30000)
    cash = next(a for a in owner.get("/api/v1/ledger/accounts").json() if a["kind"] == "cash")
    book = owner.get(f"/api/v1/ledger/accounts/{cash['id']}/book").json()
    assert book["rows"], "the sale's cash is in the book"

    url = f"/api/v1/exports/cash-book?account_id={cash['id']}"
    csv = owner.get(f"{url}&format=csv&lang=en").text.lstrip("﻿").splitlines()
    assert csv[0] == "Date,Details,Type,Debit (in),Credit (out),Balance"
    assert csv[1].split(",")[1] == "Opening balance"
    assert len(csv) == 2 + len(book["rows"])
    # the last line's balance is the book's closing balance
    assert float(csv[-1].split(",")[-1]) == float(book["closing_balance"])
    assert "30000" in csv[-1]

    page = owner.get(f"{url}&format=pdf&lang=en").text
    assert "Cash book" in page and cash["name"] in page and "30,000" in page
    # a running balance is never added up (ADR-145)
    foot = page.split('class="tot"')[1] if 'class="tot"' in page else ""
    assert str(int(float(book["closing_balance"]) * 2)) not in foot.replace(",", "")
    assert owner.get(f"{url}&format=xlsx").status_code == 200

    # the book is the owner's and the manager's (ADR-142)
    owner.post(
        "/api/v1/staff",
        json={
            "name": "Counter Boy",
            "phone": "03451117701",
            "password": "secret123",
            "role": "salesman",
        },
    )
    sm = login(client, "03451117701")
    assert sm.get(f"{url}&format=csv").status_code == 403
    # another shop's account is not found
    assert (
        owner.get(
            "/api/v1/exports/cash-book?account_id=6a73a508-1047-4868-948e-a506e519ddff"
        ).status_code
        == 404
    )
