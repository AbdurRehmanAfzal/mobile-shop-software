"""ADR-187: a printed report says the same with its colours as the screen does."""

import re
from decimal import Decimal

from app.modules.exports import a4, tones


def test_a_column_is_coloured_by_what_its_figures_mean():
    for h in ("Paid", "Received", "Money in", "Profit", "منافع"):
        assert tones.column(h) == "t-in", h
    for h in ("To give", "Owed", "Expenses", "Money out", "دینا ہے"):
        assert tones.column(h) == "t-out", h
    for h in ("Due", "Udhaar", "To get", "باقی"):
        assert tones.column(h) == "t-get", h
    # what is left on the shop's own purchases is the shop's debt
    assert tones.column("Due", "Purchases by supplier") == "t-out"
    # a price, a count, an age or a rate says nothing about money in or out
    for h in ("Total", "Cost", "Qty", "Days left", "Margin %", "Paid count", "Debit", "Credit"):
        assert tones.column(h) == "", h


def test_a_status_word_is_green_amber_or_red():
    assert [tones.word(w) for w in ("In stock", "partially_paid", "Unpaid", "Sold", "iPhone 13")] == [
        "t-in", "t-warn", "t-out", "t-get", "",
    ]  # fmt: skip


def test_the_page_puts_the_class_on_the_cell_and_nothing_else_changes():
    head = ["Bill", "Paid", "Due", "Profit", "Status"]
    rows = [["INV-1", Decimal(500), Decimal(0), Decimal(-20), "paid"]]
    out = a4._table(head, rows)
    assert '<td class="n t-in" dir="auto">500</td>' in out
    assert '<td class="n" dir="auto">0</td>' in out  # nothing left: no colour
    assert '<td class="n neg" dir="auto">-20</td>' in out  # a loss is red whatever its heading
    assert '<td class="k t-in" dir="auto">paid</td>' in out
    assert re.sub(r"<[^>]+>", " ", out).split() == ["Bill", "Paid", "Due", "Profit", "Status", "INV-1", "500", "0", "-20", "paid"]  # fmt: skip
